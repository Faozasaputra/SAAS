"""Memproses berkas nilai dan presensi yang diletakkan di folder data/masuk."""
import logging
import time

from application.extensions import db
from application.models import User
from application.services import gradebook, notifications, storage
from application.utils.clock import now

logger = logging.getLogger("saas.worker")
SETTLE_SECONDS = 3  # Berkas yang masih disalin tidak ikut dibaca.


def file_import():
    inbox = storage.folder("masuk")
    waiting = sorted(path for path in inbox.iterdir() if path.is_file() and path.suffix.lower() in (".xlsx", ".csv") and not path.name.startswith(("~", ".")))
    ready = [path for path in waiting if time.time() - path.stat().st_mtime >= SETTLE_SECONDS]
    done = failed = 0
    for path in ready:
        try:
            item = gradebook.process(path.name, path.read_bytes())
            accepted = item.status == "committed"
            _tell(item, accepted)
            db.session.commit()
        except Exception:  # Satu berkas rusak tidak boleh menahan berkas lain.
            db.session.rollback()
            logger.exception("Berkas %s gagal diproses", path.name)
            accepted = False
        # Memproses ulang berkas yang sama aman karena nilai yang tidak berubah tidak dicatat lagi.
        path.replace(storage.folder("selesai" if accepted else "gagal") / f"{now():%Y%m%d-%H%M%S}-{path.name}")
        done, failed = done + accepted, failed + (not accepted)
    if not ready:
        return f"{len(waiting)} berkas masih disalin" if waiting else None
    return f"{done} berkas diproses, {failed} berkas ditolak"


def _tell(item, accepted):
    people = {user.id: user for user in db.session.scalars(db.select(User).where(User.role == "admin", User.is_enabled.is_(True)))}
    if accepted and item.klass and item.klass.lecturer.user:
        people[item.klass.lecturer.user.id] = item.klass.lecturer.user
    title = f"Berkas {item.filename} selesai diproses" if accepted else f"Berkas {item.filename} ditolak"
    body = (f"{item.valid_rows} baris disimpan, {len(item.errors)} dilewati. Laporan siap diunduh." if accepted else gradebook.first_problem(item))
    for user in people.values():
        link = "/otomatisasi#berkas" if user.role == "admin" else f"/kelas/{item.class_id}#{'nilai' if item.kind == 'nilai' else 'kehadiran'}"
        notifications.in_app(user, title, body, "information" if accepted else "warning", link,
                             category="nilai" if item.kind == "nilai" else "kehadiran", source="Berkas masuk")
