"""Preview the public files without exposing the rest of the workspace."""

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
from pathlib import Path
import posixpath
import shutil
from tempfile import TemporaryDirectory
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
PAGES = (
    "index.html", "aboutme.html", "professional.html", "research.html",
    "publications.html", "writing.html", "projects.html", "404.html",
) + tuple(sorted(f"posts/{path.name}" for path in (ROOT / "posts").glob("*.html") if path.name != "index.html"))
ALIASES = tuple(f"{name}/index.html" for name in (
    "aboutme", "professional", "research", "publications", "writing", "projects", "posts",
))
PUBLIC_FILES = PAGES + ALIASES + (
    "CNAME", ".nojekyll", "feed.xml", "assets/css/style.css",
    "assets/js/navigation.js", "assets/js/theme.js", "assets/js/field.js", "assets/js/research.js", "CV/Yaqi-Hou-CV-Academia.pdf",
    "CV/Yaqi-Hou-CV-Industry.pdf",
    "licenses/afacad-OFL.txt", "licenses/publicsans-OFL.txt",
)


# Demos linked from posts. One that isn't published yet exists only locally, so each is optional.
PUBLIC_FILES += tuple(name for name in ("demos/inverted-audit.html",) if (ROOT / name).is_file())
PUBLIC_FOLDERS = ("assets/img", "assets/fonts")


def is_post(relative):
    """A post page: posts/<slug>.html. Checked on each request, so a new post needs no restart."""
    parts = relative.split("/")
    return len(parts) == 2 and parts[0] == "posts" and parts[1].endswith(".html")


def is_public(relative):
    return (relative in PUBLIC_FILES or is_post(relative)
            or any(relative.startswith(folder + "/") for folder in PUBLIC_FOLDERS))


def copy_public_files(destination):
    for relative in PUBLIC_FILES:
        target = destination / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT / relative, target)
    for folder in PUBLIC_FOLDERS:
        shutil.copytree(ROOT / folder, destination / folder)


class Handler(SimpleHTTPRequestHandler):
    def send_error(self, code, message=None, explain=None):
        if code != 404:
            return super().send_error(code, message, explain)
        body = (Path(self.directory) / "404.html").read_bytes()
        self.send_response(404)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)


# Injected into every page in --live mode only; the files on disk never change.
RELOAD_SCRIPT = b"""<script>(() => {
  let seen = null;
  const check = () => fetch('/__live', { cache: 'no-store' }).then(r => r.text()).then(stamp => {
    if (seen !== null && stamp !== seen) location.reload();
    seen = stamp;
  }).catch(() => {}).finally(() => setTimeout(check, 1000));
  check();
})();</script>"""


def public_stamp():
    """Newest modification time among the public files: changes whenever one is saved."""
    paths = [ROOT / name for name in PUBLIC_FILES] + list((ROOT / "posts").glob("*.html"))
    for folder in PUBLIC_FOLDERS:
        paths.extend((ROOT / folder).rglob("*"))
    return str(max(path.stat().st_mtime_ns for path in paths if path.is_file()))


class LiveHandler(Handler):
    """Serve the working copy directly, limited to the public files, and reload pages on change."""

    def end_headers(self):
        # Fonts never change while editing: cache them, so pages don't flash the fallback
        # font on every navigation. Everything else is always fetched fresh.
        fonts = self.path.split("?", 1)[0].startswith("/assets/fonts/")
        self.send_header("Cache-Control", "max-age=3600" if fonts else "no-store")
        super().end_headers()

    def send_bytes(self, body, content_type):
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        return BytesIO(body)

    def send_head(self):
        path = unquote(urlsplit(self.path).path)
        if path == "/__live":
            return self.send_bytes(public_stamp().encode(), "text/plain")
        relative = posixpath.normpath(path).lstrip("/")
        if relative in ("", "."):
            relative = "index.html"
        elif path.endswith("/"):
            relative += "/index.html"
        if ".." in relative.split("/"):
            self.send_error(404)
            return None
        if (ROOT / relative).is_dir() and is_public(relative + "/index.html"):
            return super().send_head()  # redirects /aboutme to /aboutme/
        if not is_public(relative) or not (ROOT / relative).is_file():
            self.send_error(404)
            return None
        if relative.endswith(".html"):
            body = (ROOT / relative).read_bytes()
            body = body.replace(b"</body>", RELOAD_SCRIPT + b"</body>", 1)
            return self.send_bytes(body, "text/html; charset=utf-8")
        return super().send_head()


class Server(ThreadingHTTPServer):
    # The default listen queue of 5 drops connections when a hard reload asks for every file
    # at once; browsers then retry after a second or more, so scripts arrive late.
    request_queue_size = 64


def serve(args, handler, note):
    with Server((args.host, args.port), handler) as server:
        print(f"Preview: http://{args.host}:{server.server_port}/", flush=True)
        print(f"{note} Ctrl-C to stop.", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--host", default="127.0.0.1",
                        help="Address to listen on, e.g. the tailnet IP from `tailscale ip -4` to test on a phone")
    parser.add_argument("--live", action="store_true",
                        help="Serve the working copy directly and reload open pages when a public file changes")
    args = parser.parse_args()
    if args.live:
        serve(args, partial(LiveHandler, directory=str(ROOT)), "Live: pages reload when a public file is saved.")
        return
    with TemporaryDirectory(prefix="yaqihou-preview-") as directory:
        copy_public_files(Path(directory))
        serve(args, partial(Handler, directory=directory), "Restart this command after editing files.")


if __name__ == "__main__":
    main()
