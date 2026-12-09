"""Capture a privacy-safe screenshot of a locally running demo app for the Projects gallery.

Opens a URL in headless Chrome, runs the in-page redaction (`redact.js`) with the private
term list (read at runtime from `docs-dev/private-terms.txt`, which is never public) plus
built-in patterns, runs it again after 500 ms, then scans every visible string the page
still holds. Any remaining match aborts the capture: nothing is written. Otherwise the
PNG goes to a scratch folder and a metadata-free WebP goes to
`assets/img/projects/<slug>.webp` (or `<slug>-phone.webp` with --phone). Each capture is
logged (pattern names and counts only, never the values) to
`docs-dev/sprint-notes/screenshots-log.md`.

Usage:
  uv run --no-project --with playwright --with pillow python scripts/capture/capture.py \
      URL SLUG [--phone] [--viewport 1440x900] [--scale 1] [--dark] [--wait-for CSS]
      [--click CSS ...] [--init-js JS] [--pre-js JS] [--delay MS] [--scratch DIR] [--dry-run] [--json]

Exit codes: 0 saved, 2 aborted by the final scan, 1 other error.
"""

import argparse
import datetime
import io
import json
from pathlib import Path
import re
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[2]
TERMS = ROOT / "docs-dev" / "private-terms.txt"
OUT_DIR = ROOT / "assets" / "img" / "projects"
LOG = ROOT / "docs-dev" / "sprint-notes" / "screenshots-log.md"
REDACT_JS = Path(__file__).with_name("redact.js").read_text()
MAX_BYTES = 250 * 1024

# Same built-ins as redact.js, in Python syntax, for the final scan.
BUILT_IN = [
    ("IPv4 address", r"(?<![\d.])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\d.])"),
    ("IPv6 address", r"(?<![\w:])(?:[0-9a-f]{1,4}:){4,7}[0-9a-f]{1,4}(?![\w:])"),
    ("tailnet name", r"[\w-]+\.ts\.net\b"),
    ("loopback with port", r"\b(?:localhost|127\.0\.0\.1):\d+"),
    ("home path", r"/home/[\w.-]+"),
    ("mac home path", r"/Users/[\w.-]+"),
    ("email address", r"\b[\w.+-]+@[\w-]+\.[\w.-]+\b"),
    ("synced-folder path", r"~/Dropbox/[^\s\"']*|Dropbox/\d\d-"),
    ("currency amount", r"[$€£¥]\s?-?\d"),
    ("currency code amount", r"\b(?:USD|EUR|GBP|CNY|RMB)\s?-?\d|\b\d[\d,.]*\s?(?:USD|EUR|GBP|CNY|RMB|dollars?)\b"),
]

# Collects every string a viewer could see (or a screen reader could read).
COLLECT_JS = r"""() => {
  const out = [document.title];
  const ATTRS = ["title", "alt", "value", "placeholder", "aria-label"];
  const visit = (root) => {
    const doc = root.ownerDocument || root;
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) out.push(n.nodeValue);
    for (const el of root.querySelectorAll ? root.querySelectorAll("*") : []) {
      for (const a of ATTRS) { const v = el.getAttribute(a); if (v) out.push(v); }
      if ("value" in el && typeof el.value === "string") out.push(el.value);
      if (el.shadowRoot) visit(el.shadowRoot);
      if (el.tagName === "IFRAME") {
        try { const d = el.contentDocument; if (d && d.documentElement) { out.push(d.title); visit(d.documentElement); } }
        catch (e) { out.push("[cross-origin iframe]"); }
      }
    }
  };
  if (document.body) out.push(document.body.innerText);
  visit(document.documentElement);
  return out.filter(Boolean).join("\n");
}"""


def load_terms(path=TERMS):
    """Return [(name, python_regex, js_source, fake)] from the private term list."""
    rules = []
    if not path.is_file():
        raise SystemExit(f"no term list at {path}: refusing to capture without it")
    for number, raw in enumerate(path.read_text().splitlines(), 1):
        line, fake = (raw.rsplit(" = ", 1) + [""])[:2] if " = " in raw else (raw, "")
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("writing:"):
            line = line[len("writing:"):]
        if line.startswith("re:"):
            source = line[3:]
        else:
            source = r"(?<!\w)" + re.escape(line) + r"(?!\w)"
        name = f"term (line {number})"
        rules.append((name, re.compile(source, re.I), source, fake.strip() or "redacted"))
    return rules


def scan(text, terms):
    hits = {}
    checks = [(n, r) for n, r, _, _ in terms] + [(n, re.compile(p, re.I)) for n, p in BUILT_IN]
    for name, regex in checks:
        count = len(regex.findall(text))
        if count:
            hits[name] = count
    return hits


def to_webp(png_bytes, dest):
    from PIL import Image

    source = Image.open(io.BytesIO(png_bytes)).convert("RGB")
    image = Image.new("RGB", source.size)  # a fresh image carries no metadata at all
    image.paste(source)
    for quality in (80, 72, 64, 56):
        buffer = io.BytesIO()
        image.save(buffer, "WEBP", quality=quality, method=6)
        if buffer.tell() <= MAX_BYTES:
            break
    while buffer.tell() > MAX_BYTES and image.width > 600:
        image = image.resize((int(image.width * 0.85), int(image.height * 0.85)), Image.LANCZOS)
        buffer = io.BytesIO()
        image.save(buffer, "WEBP", quality=72, method=6)
    dest.write_bytes(buffer.getvalue())
    return buffer.tell(), image.size


def log(entry):
    LOG.parent.mkdir(parents=True, exist_ok=True)
    new = not LOG.exists()
    with LOG.open("a") as handle:
        if new:
            handle.write("# Screenshot capture log\n\nPattern names and counts only; values are never logged.\n\n")
        handle.write(entry + "\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("url")
    parser.add_argument("slug", help="image name in assets/img/projects (no extension)")
    parser.add_argument("--phone", action="store_true", help="390x844 at 2x, saved as <slug>-phone.webp")
    parser.add_argument("--viewport", default=None, help="WxH (default 1440x900, or 390x844 with --phone)")
    parser.add_argument("--scale", type=float, default=None, help="device scale factor (default 1, phone 2)")
    parser.add_argument("--dark", action="store_true", help="prefer the dark color scheme")
    parser.add_argument("--wait-for", default=None, help="CSS selector to wait for before capturing")
    parser.add_argument("--click", action="append", default=[], help="CSS selector to click first (repeatable)")
    parser.add_argument("--init-js", default=None, help="JS run before any page script (e.g. set localStorage)")
    parser.add_argument("--pre-js", default=None, help="JS expression to evaluate before redaction")
    parser.add_argument("--delay", type=int, default=800, help="ms to wait after load and actions")
    parser.add_argument("--scratch", type=Path, default=None, help="folder for the raw PNG")
    parser.add_argument("--dry-run", action="store_true", help="scan and save the PNG only; no WebP, no log")
    parser.add_argument("--json", action="store_true", help="print the result as JSON")
    args = parser.parse_args()

    from playwright.sync_api import sync_playwright

    terms = load_terms()
    rules = [{"name": n, "pattern": js, "fake": fake} for n, _, js, fake in terms]
    width, height = map(int, (args.viewport or ("390x844" if args.phone else "1440x900")).split("x"))
    scale = args.scale or (2 if args.phone else 1)
    name = f"{args.slug}-phone" if args.phone else args.slug
    scratch = args.scratch or Path(tempfile.gettempdir())
    scratch.mkdir(parents=True, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        context = browser.new_context(
            viewport={"width": width, "height": height}, device_scale_factor=scale,
            color_scheme="dark" if args.dark else "light", is_mobile=args.phone, has_touch=args.phone,
        )
        if args.init_js:
            context.add_init_script(args.init_js)
        page = context.new_page()
        page.goto(args.url, wait_until="networkidle", timeout=30000)
        if args.wait_for:
            page.wait_for_selector(args.wait_for, timeout=15000)
        for selector in args.click:
            page.click(selector, timeout=10000)
            page.wait_for_timeout(400)
        if args.pre_js:
            page.evaluate(args.pre_js)
        page.wait_for_timeout(args.delay)
        counts = {}
        for _ in range(2):
            for item in page.evaluate(REDACT_JS, rules):
                counts[item["pattern"]] = counts.get(item["pattern"], 0) + item["count"]
            page.wait_for_timeout(500)
        # One more pass right before the shot, in case the page re-rendered.
        for item in page.evaluate(REDACT_JS, rules):
            counts[item["pattern"]] = counts.get(item["pattern"], 0) + item["count"]
        remaining = scan(page.evaluate(COLLECT_JS), terms)
        if remaining:
            browser.close()
            result = {"slug": name, "status": "aborted", "remaining": remaining, "replaced": counts}
            print(json.dumps(result) if args.json else f"ABORT {name}: still matching {remaining}", file=sys.stderr)
            if not args.dry_run:
                log(f"- {datetime.datetime.now():%Y-%m-%d %H:%M} `{name}` ABORTED: remaining {remaining}; replaced {counts}")
            raise SystemExit(2)
        png = page.screenshot(type="png")
        browser.close()

    png_path = scratch / f"{name}.png"
    png_path.write_bytes(png)
    result = {"slug": name, "status": "dry-run" if args.dry_run else "saved", "png": str(png_path), "replaced": counts}
    if not args.dry_run:
        OUT_DIR.mkdir(parents=True, exist_ok=True)
        dest = OUT_DIR / f"{name}.webp"
        size, dims = to_webp(png, dest)
        result.update(webp=str(dest.relative_to(ROOT)), bytes=size, size=list(dims))
        replaced = ", ".join(f"{k} x{v}" for k, v in sorted(counts.items())) or "nothing"
        log(f"- {datetime.datetime.now():%Y-%m-%d %H:%M} `{dest.name}` ({dims[0]}x{dims[1]}, {size // 1024} KB, "
            f"viewport {width}x{height}@{scale}x): replaced {replaced}")
    print(json.dumps(result) if args.json else result)


if __name__ == "__main__":
    main()
