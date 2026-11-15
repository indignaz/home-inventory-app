"""Local preview server for Home Inventory.

Serves ./app on 127.0.0.1 only, with correct file types (Windows can report
.js as text/plain, which stops the app loading) and no browser caching.
Started hidden by restart.ps1; not needed once the app is published.
"""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "app"


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".html": "text/html",
        ".js": "text/javascript",
        ".css": "text/css",
        ".json": "application/json",
        ".png": "image/png",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8650
    if not ROOT.is_dir():
        sys.exit(f"App folder not found: {ROOT}")
    httpd = ThreadingHTTPServer(("127.0.0.1", port), partial(Handler, directory=str(ROOT)))
    print(f"Home Inventory on http://localhost:{port}", flush=True)
    httpd.serve_forever()


if __name__ == "__main__":
    main()
