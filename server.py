import http.server
import socketserver

class CORSRequestHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        # These two headers force the browser to unlock shared memory for FFmpeg
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        super().end_headers()

port = 8000
with socketserver.TCPServer(("", port), CORSRequestHandler) as httpd:
    print(f"GOZERI1 Local Engine active on http://localhost:{port}")
    httpd.serve_forever()