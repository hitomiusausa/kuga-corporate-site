"""Local static preview with the same .html URLs as Cloudflare Pages."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import os
os.chdir(Path(__file__).resolve().parents[1])
class Handler(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        result = super().translate_path(path)
        if not Path(result).exists() and not Path(urlsplit(path).path).suffix and Path(result + '.html').is_file():
            return result + '.html'
        return result
ThreadingHTTPServer(('127.0.0.1', 8791), Handler).serve_forever()
