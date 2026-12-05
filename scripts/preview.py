"""Local design preview using sample records; never bundled with the add-on."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse
ROOT = Path(__file__).resolve().parents[1]
class Preview(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)
    def do_GET(self):
        name = urlparse(self.path).path
        if name == '/mobile':
            body = b'''<!doctype html><html><title>LeetSync narrow-screen review</title><style>body{margin:0;background:#d9ded3;display:flex;gap:24px;padding:20px;align-items:start}iframe{width:390px;height:844px;border:0;flex:none}</style><iframe title="Dashboard" src="/extension/dashboard.html?empty"></iframe><iframe title="GitHub setup" src="/extension/options.html?empty"></iframe><iframe title="Popup" src="/extension/popup.html?empty"></iframe></html>'''
            self.send_response(200)
            self.send_header('Content-Type', 'text/html')
            self.end_headers()
            self.wfile.write(body)
            return
        if name.startswith('/extension/') and name.endswith('.html'):
            path = ROOT / name.lstrip('/')
            if path.is_file() and path.parent == ROOT / 'extension':
                html = path.read_text().replace('<script src="core.js">', '<script src="/scripts/preview-api.js"></script><script src="core.js">')
                body = html.encode()
                self.send_response(200)
                self.send_header('Content-Type', 'text/html; charset=utf-8')
                self.send_header('Content-Length', str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return
        super().do_GET()
if __name__ == '__main__':
    print('Design preview: http://127.0.0.1:4174/extension/dashboard.html', flush=True)
    ThreadingHTTPServer(('127.0.0.1', 4174), Preview).serve_forever()
