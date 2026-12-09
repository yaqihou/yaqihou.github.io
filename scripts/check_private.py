"""Scan every public file for private details before anything is published.

Reads the private term list (default `docs-dev/private-terms.txt`, never public) and a
set of built-in patterns, then scans the public files: the preview allowlist, every
file under `posts/`, `projects/` and `assets/img/projects/`, and `feed.xml`. Text files
are scanned as text (SVG included); images are scanned for metadata (EXIF, XMP, PNG
text chunks, WebP EXIF/XMP) and for readable strings. Any hit fails the run.

Term list format, one per line (`#` starts a comment):
  plain words        case-insensitive literal, matched on word boundaries
  re:<regex>         a Python regular expression (case-insensitive)
  writing:<line>     only for the new writing files (posts, Writing, Projects, feed,
                     project images); the older pages are not checked for it
  ... = <fake>       a replacement used by the screenshot redaction; ignored here

Usage: uv run --no-project python scripts/check_private.py [--terms FILE] [--json]
"""

import argparse
import json
from pathlib import Path
import re
import sys

from preview import PUBLIC_FILES, PUBLIC_FOLDERS, ROOT

TEXT_SUFFIXES = {".html", ".css", ".js", ".xml", ".svg", ".txt", ".md", ".json", ""}
IMAGE_SUFFIXES = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".webm", ".avif"}
WRITING_PREFIXES = ("posts/", "projects/", "assets/img/projects/")
WRITING_FILES = {"writing.html", "projects.html", "feed.xml", "writing/index.html", "projects/index.html"}

# Built-in patterns: (name, regex, writing-only)
BUILT_IN = [
    ("IPv4 address", r"(?<![\d.])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\d.])", False),
    ("IPv6 address", r"(?<![\w:])(?:[0-9a-f]{1,4}:){4,7}[0-9a-f]{1,4}(?![\w:])", False),
    ("tailnet name", r"[\w-]+\.ts\.net\b", False),
    ("home path", r"/(?:home|Users)/[a-z_][\w.-]*", False),
    ("synced-folder path", r"~/Dropbox/|Dropbox/\d\d-", False),
    ("email address", r"\b[\w.+-]+@[\w-]+\.[\w.-]+\b", False),
    ("currency amount", r"(?:[$€£¥]\s?\d)|(?:\b\d[\d,.]*\s?(?:USD|EUR|GBP|CNY|RMB|dollars?)\b)|(?:\bUSD\s?\d)", True),
    ("loopback address with port", r"\b(?:localhost|127\.0\.0\.1):\d+", True),
    ("port number", r"\bports? \d{3,5}\b|(?<![\d:]):\d{4,5}\b", True),
]

# Allowed on purpose (public facts already on the site).
ALLOW = [
    re.compile(r"https://yaqihou\.goatcounter\.com/count"),
    re.compile(r"Chase, Chin, Oppezzo and Schwartz"),  # author list of a cited paper, not a bank
]


def load_terms(path):
    terms = []
    if not path.is_file():
        return terms, False
    for number, raw in enumerate(path.read_text().splitlines(), 1):
        line = raw.rsplit(" = ", 1)[0].strip()
        if not line or line.startswith("#"):
            continue
        writing = line.startswith("writing:")
        if writing:
            line = line[len("writing:"):]
        if line.startswith("re:"):
            pattern = line[3:]
        else:
            pattern = r"(?<!\w)" + re.escape(line) + r"(?!\w)"
        try:
            terms.append((f"term (line {number})", re.compile(pattern, re.I), writing))
        except re.error as error:
            raise SystemExit(f"{path}:{number}: bad regex: {error}")
    return terms, True


def public_files():
    files = set(PUBLIC_FILES)
    # scripts/ is not part of the site, but GitHub Pages serves every committed file
    for folder in PUBLIC_FOLDERS + ("posts", "projects", "writing", "assets/img/projects", "scripts"):
        base = ROOT / folder
        if base.is_dir():
            files.update(p.relative_to(ROOT).as_posix() for p in base.rglob("*") if p.is_file())
    for name in ("feed.xml", "writing.html", "projects.html"):
        if (ROOT / name).is_file():
            files.add(name)
    return sorted(files)


def is_writing(relative):
    return relative in WRITING_FILES or relative.startswith(WRITING_PREFIXES)


def image_metadata(data):
    """Names of metadata blocks found in an image file."""
    found = []
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        position = 8
        while position + 8 <= len(data):
            length = int.from_bytes(data[position:position + 4], "big")
            kind = data[position + 4:position + 8]
            if kind in (b"tEXt", b"zTXt", b"iTXt", b"eXIf", b"tIME"):
                found.append(kind.decode())
            position += 12 + length
    elif data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        position = 12
        while position + 8 <= len(data):
            kind = data[position:position + 4]
            length = int.from_bytes(data[position + 4:position + 8], "little")
            if kind in (b"EXIF", b"XMP "):
                found.append(kind.decode().strip())
            position += 8 + length + (length & 1)
    elif data[:2] == b"\xff\xd8":
        if b"Exif\x00\x00" in data[:65536]:
            found.append("EXIF")
        if b"http://ns.adobe.com/xap/1.0/" in data[:65536]:
            found.append("XMP")
    return found


def scan(relative, terms):
    path = ROOT / relative
    suffix = path.suffix.lower()
    hits = []
    writing = is_writing(relative)
    data = path.read_bytes()
    if suffix in IMAGE_SUFFIXES:
        if writing:
            for block in image_metadata(data):
                hits.append((relative, 0, "image metadata", block))
        text = " ".join(s.decode("latin-1") for s in re.findall(rb"[\x20-\x7e]{6,}", data))
        checks = [t for t in terms if not t[2] or writing]
        lines = [text]
    elif suffix in TEXT_SUFFIXES:
        text = data.decode("utf-8", errors="replace")
        lines = text.splitlines()
        checks = [(n, re.compile(p, re.I), w) for n, p, w in BUILT_IN] + terms
        checks = [c for c in checks if not c[2] or writing]
    else:
        return hits
    for number, line in enumerate(lines, 1):
        for name, pattern, _ in checks:
            for match in pattern.finditer(line):
                if any(a.search(line[max(0, match.start() - 60):match.end() + 60]) for a in ALLOW):
                    continue
                hits.append((relative, number if suffix not in IMAGE_SUFFIXES else 0, name, match.group(0)))
    return hits


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--terms", type=Path, default=ROOT / "docs-dev" / "private-terms.txt")
    parser.add_argument("--json", action="store_true", help="print hits as JSON (for agents and scripts)")
    args = parser.parse_args()
    terms, have_list = load_terms(args.terms)
    files = public_files()
    hits = [hit for relative in files for hit in scan(relative, terms)]
    if args.json:
        print(json.dumps({"files": len(files), "term_list": have_list, "hits": [
            {"file": f, "line": n, "rule": r, "match": m if r.startswith(("IPv", "port", "currency", "image")) else "<hidden>"}
            for f, n, r, m in hits]}, indent=2))
    else:
        if not have_list:
            print(f"warning: no term list at {args.terms}; built-in patterns only", file=sys.stderr)
        for relative, number, rule, match in hits:
            # Term matches are not echoed in full: the output may be pasted somewhere.
            shown = match if not rule.startswith("term") else match[:2] + "…"
            print(f"{relative}:{number}: {rule}: {shown}")
    if hits:
        raise SystemExit(f"FAIL: {len(hits)} private-looking hit(s) in {len(files)} public files.")
    if not args.json:
        print(f"PASS: {len(files)} public files, {len(terms)} private terms, {len(BUILT_IN)} built-in patterns, 0 hits.")


if __name__ == "__main__":
    main()
