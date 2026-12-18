"""Check public routes, local links and assets, the feed (if any), and that no build sources return."""

import argparse
from html.parser import HTMLParser
import re
from urllib.parse import unquote, urljoin, urlsplit
import xml.etree.ElementTree as ET

from preview import ALIASES, DEV_DIR, PAGES, PUBLIC_FILES, ROOT

DEV = False


class Page(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.links = []
        self.ids = set()
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if "id" in attrs:
            self.ids.add(attrs["id"])
        for attr in ("href", "src"):
            if attrs.get(attr):
                self.links.append(attrs[attr])


def resolve(url):
    relative = unquote(urlsplit(url).path).lstrip("/")
    if DEV and (DEV_DIR / relative).is_file():
        return DEV_DIR / relative
    path = ROOT / relative
    if path.is_dir():
        path = path / "index.html"
    return path


def site_path(target):
    """A resolved file's path in the site, whichever folder it came from."""
    base = DEV_DIR if DEV and DEV_DIR in target.parents else ROOT
    return target.relative_to(base).as_posix()


def main():
    global DEV
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dev", action="store_true",
                        help="check the development view (.dev-site/ over the working copy): drafts included")
    DEV = parser.parse_args().dev
    names = PAGES + ALIASES
    if DEV:
        if not DEV_DIR.is_dir():
            raise SystemExit("No .dev-site/: run `scripts/writing.py --dev` first.")
        extra = sorted(p.relative_to(DEV_DIR).as_posix() for p in DEV_DIR.rglob("*.html"))
        names += tuple(name for name in extra if name not in names)
    errors = []
    marker = ROOT / ".nojekyll"
    if not marker.is_file() or marker.read_bytes() != b"":
        errors.append("GitHub Pages requires the empty root .nojekyll marker for this site.")
    if (ROOT / "CNAME").read_text().strip() != "yaqihou.com":
        errors.append("CNAME does not match the configured GitHub Pages domain: yaqihou.com")
    pages = {name: Page(resolve(name).read_text()) for name in names}
    for name in PUBLIC_FILES:
        if not (ROOT / name).is_file():
            errors.append(f"Missing public file: {name}")
    for name, page in pages.items():
        source = resolve(name).read_text()
        if re.search(r'\{%|\{\{|\A---\s*\n', source):
            errors.append(f"Unrendered template/front matter: {name}")
        # Review threads (review-threads/1) exist only in the dev view: nothing of them may be
        # published. In the dev view, their endpoint is served by the preview, not a file.
        if not DEV:
            for trace in ("THREAD t", "data-review-thread-", 'rel="review-threads"'):
                if trace in source:
                    errors.append(f"{name}: review-thread trace {trace!r} in a public page")
        for link in page.links:
            url = urlsplit(urljoin("/" + name, link))
            if url.scheme or url.netloc or (DEV and url.path.startswith("/__dev/")):
                continue
            target = resolve(url.path)
            if not target.is_file():
                errors.append(f"{name}: missing target {link}")
                continue
            relative = site_path(target)
            if relative in ALIASES:
                relative = relative.split("/")[0] + ".html"
            if url.fragment and relative in pages and unquote(url.fragment) not in pages[relative].ids:
                errors.append(f"{name}: missing anchor {link}")
    css = (ROOT / "assets/css/style.css").read_text()
    for asset in re.findall(r'url\([\'\"]?([^\)\'\"]+)', css):
        if not urlsplit(asset).scheme and not resolve(urljoin("/assets/css/style.css", asset)).is_file():
            errors.append(f"CSS: missing asset {asset}")
    if resolve("feed.xml").is_file():
        feed = ET.parse(resolve("feed.xml"))
        ns = {"a": "http://www.w3.org/2005/Atom"}
        for link in feed.findall(".//a:link", ns):
            href = link.attrib["href"]
            if not href.startswith("https://yaqihou.com/") or not resolve(href).is_file():
                errors.append(f"Invalid feed link: {href}")
    for name in ("Gemfile", "Gemfile.lock", "_config.yml", "_layouts", "_includes", "_posts", "_data", "assets/css/style.scss", "jekyll"):
        if (ROOT / name).exists():
            errors.append(f"Obsolete build source remains: {name}")
    if errors:
        raise SystemExit("\n".join(errors))
    print(f"PASS{' (dev view)' if DEV else ''}: {len(names) - len(ALIASES)} pages, {len(ALIASES)} aliases, local links/anchors, CSS assets, feed, no build sources" + ("" if DEV else ", no review threads") + ".")


if __name__ == "__main__":
    main()
