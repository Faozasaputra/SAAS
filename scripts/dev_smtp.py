"""Server email lokal untuk demo. Email tidak keluar dari komputer, hanya disimpan di instance/outbox.

Isi .env: SMTP_HOST=127.0.0.1, SMTP_PORT=8025, SMTP_USE_TLS=false, MAIL_FROM=saas@example.com
Perlu: pip install -r requirements-dev.txt
"""
import time
from pathlib import Path

from aiosmtpd.controller import Controller

FOLDER = Path(__file__).resolve().parent.parent / "instance" / "outbox"


class Outbox:
    async def handle_DATA(self, server, session, envelope):
        path = FOLDER / f"{time.time_ns()}.eml"
        path.write_bytes(envelope.content)
        print("Diterima untuk", ", ".join(envelope.rcpt_tos), "->", path.name, flush=True)
        return "250 OK"


if __name__ == "__main__":
    FOLDER.mkdir(parents=True, exist_ok=True)
    controller = Controller(Outbox(), hostname="127.0.0.1", port=8025)
    controller.start()
    print("Server email demo aktif di 127.0.0.1:8025. Ctrl+C untuk berhenti.")
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        controller.stop()
