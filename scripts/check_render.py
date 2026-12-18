"""Render pages in headless Chrome at three widths and both themes, and check for overflow.

Copies the public files to a temporary folder, serves them on a loopback port it picks
itself, and stops the server when done. Nothing is served from the working copy.

    uv run --no-project --with playwright python scripts/check_render.py [--dev] [--shots DIR] [--json] [pages...]

--dev renders the development view (.dev-site/ over the public files), drafts included.
Default pages that the chosen view doesn't have (drafts, in production) are skipped.

Exit code 0 when every render passes, 1 otherwise.
"""

import argparse
import json
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parent))
from preview import DEV_DIR, copy_public_files  # noqa: E402

DEFAULT_PAGES = (
    "writing.html", "posts/home-cooked-software.html", "posts/2026-12-09-growing-without-a-blueprint.html",
    "posts/home-cooked-software-all.html",
    "posts/2026-12-08-small-services-one-box.html", "posts/2026-12-08-reading-my-own-record.html",
    "posts/2026-12-08-three-small-apps.html", "projects.html",
)
WIDTHS = (390, 820, 1280)
THEMES = ("light", "dark")

PROBE = """() => {
  const doc = document.documentElement;
  const wide = [];
  for (const el of document.querySelectorAll('main *')) {
    const r = el.getBoundingClientRect();
    if (r.width && (r.right > doc.clientWidth + 1 || r.left < -1)) {
      const box = el.closest('pre, table, .table-wrap');
      if (box && box.scrollWidth > box.clientWidth) continue;   // scrolls on purpose
      wide.push(el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : ''));
    }
  }
  const diagrams = [...document.querySelectorAll('svg.diagram')]
    .filter(s => getComputedStyle(s).display !== 'none')
    .map(s => {
      const t = s.querySelector('text.small') || s.querySelector('text');
      return t ? Math.round(t.getBoundingClientRect().height * 10) / 10 : null;
    });
  const imgs = [...document.images].filter(i => i.naturalWidth === 0).map(i => i.src);
  return {
    overflow: doc.scrollWidth > doc.clientWidth + 1,
    scrollWidth: doc.scrollWidth, clientWidth: doc.clientWidth,
    wide: [...new Set(wide)].slice(0, 8), diagrams, brokenImages: imgs,
    shownTheme: doc.dataset.theme,
  };
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("pages", nargs="*")
    parser.add_argument("--dev", action="store_true", help="render the development view, drafts included")
    parser.add_argument("--shots", type=Path, help="save a full-page PNG of every render here")
    parser.add_argument("--json", action="store_true", help="print results as JSON")
    args = parser.parse_args()

    from playwright.sync_api import sync_playwright

    results = []
    with TemporaryDirectory() as tmp:
        site = Path(tmp) / "site"
        copy_public_files(site, dev=args.dev)
        if not args.pages:
            args.pages = [name for name in DEFAULT_PAGES if (site / name).is_file()]
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=str(site)))
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        base = f"http://127.0.0.1:{server.server_address[1]}/"
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(channel="chrome")
                for theme in THEMES:
                    for width in WIDTHS:
                        ctx = browser.new_context(viewport={"width": width, "height": 900})
                        ctx.add_init_script(f"localStorage.setItem('yaqihou-theme', '{theme}')")
                        page = ctx.new_page()
                        errors = []
                        page.on("pageerror", lambda e, errors=errors: errors.append(str(e)))
                        for name in args.pages:
                            errors.clear()
                            page.goto(base + name, wait_until="networkidle")
                            page.evaluate("""async () => {
                              for (const img of document.images) img.loading = 'eager';
                              await Promise.all([...document.images].map(i => i.decode().catch(() => {})));
                            }""")
                            info = page.evaluate(PROBE)
                            small = [h for h in info["diagrams"] if h is not None and h < 9]
                            ok = (not info["overflow"] and not info["brokenImages"] and not errors
                                  and info["shownTheme"] == theme and not small)
                            row = dict(page=name, width=width, theme=theme, ok=ok, errors=list(errors), **info)
                            results.append(row)
                            if args.shots:
                                args.shots.mkdir(parents=True, exist_ok=True)
                                stem = name.replace("/", "_").removesuffix(".html")
                                page.screenshot(path=str(args.shots / f"{stem}-{width}-{theme}.png"), full_page=True)
                        ctx.close()
                browser.close()
        finally:
            server.shutdown()
            server.server_close()

    if args.json:
        print(json.dumps(results, indent=1))
    else:
        for r in results:
            flag = "ok  " if r["ok"] else "FAIL"
            extra = "" if r["ok"] else f"  overflow={r['overflow']} wide={r['wide']} diagrams={r['diagrams']} img={r['brokenImages']} js={r['errors']}"
            print(f"{flag} {r['theme']:5} {r['width']:4} {r['page']}  text px={r['diagrams']}{extra}")
        bad = sum(not r["ok"] for r in results)
        print(("PASS" if not bad else "FAIL") + f": {len(results) - bad}/{len(results)} renders")
    return 0 if all(r["ok"] for r in results) else 1


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


if __name__ == "__main__":
    sys.exit(main())
