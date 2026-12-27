"""Servidor de desarrollo de la página (deploy/website): igual que `python -m http.server`, pero sin caché.
El navegador, con el servidor común, guarda copias de entrada.js, entrada.css y los videos y no muestra los cambios al recargar."""
import functools
import http.server
import os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "website")


class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, max-age=0")
        super().end_headers()


if __name__ == "__main__":
    handler = functools.partial(NoCache, directory=ROOT)
    http.server.ThreadingHTTPServer(("127.0.0.1", 8790), handler).serve_forever()
