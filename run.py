"""Menjalankan web server. Pakai --debug saat pengembangan."""
import os
import sys

from application import create_app

app = create_app()

if __name__ == "__main__":
    host, port = os.getenv("APP_HOST", "127.0.0.1"), int(os.getenv("APP_PORT", "5000"))
    if "--debug" in sys.argv:
        app.run(host=host, port=port, debug=True)
    else:
        from waitress import serve
        print(f"SAAS berjalan di http://{host}:{port}  (Ctrl+C untuk berhenti)")
        serve(app, host=host, port=port, threads=8)
