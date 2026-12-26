"""Penyimpanan berkas pengguna di luar kode aplikasi.

data/foto             foto profil, selalu ditulis ulang sebagai JPEG persegi
data/pengumpulan/<id> berkas tugas per tugas
data/masuk            berkas nilai dan presensi yang menunggu worker
data/selesai, gagal   berkas masuk yang sudah diproses
data/laporan          laporan hasil pemrosesan berkas
"""
import io
import re
import secrets
import zipfile
from pathlib import Path

from flask import current_app
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy import event

from ..extensions import db
from ..utils.errors import NotFound, ValidationError

PHOTO_BYTES, PHOTO_PIXELS, PHOTO_SIDE = 3 * 1024 * 1024, 40_000_000, 512
SUBMISSION_BYTES = 10 * 1024 * 1024
# ekstensi: awalan isi berkas yang sah. Kosong berarti teks biasa.
SIGNATURES = {"pdf": b"%PDF", "docx": b"PK", "xlsx": b"PK", "pptx": b"PK", "zip": b"PK", "jpg": b"\xff\xd8\xff", "jpeg": b"\xff\xd8\xff",
              "png": b"\x89PNG", "txt": b"", "py": b"", "sql": b""}


def folder(*parts):
    path = Path(current_app.config["DATA_DIR"]).joinpath(*parts)
    path.mkdir(parents=True, exist_ok=True)
    return path


def locate(area, name):
    """Lokasi berkas tersimpan. Nama dengan jalur lain ditolak."""
    root = folder(area).resolve()
    path = (root / name).resolve()
    if root not in path.parents or not path.is_file():
        raise NotFound("Berkas tidak ditemukan.")
    return path


def _pending():
    return db.session.info.setdefault("berkas", {"baru": [], "buang": []})


def discard(area, name):
    """Hapus berkas setelah transaksi tersimpan. Bila transaksi batal, berkas tetap ada."""
    if name:
        _pending()["buang"].append(folder(area) / name)


def write(path, content):
    path.write_bytes(content)
    _pending()["baru"].append(path)  # Dihapus lagi bila transaksi batal.


@event.listens_for(db.session, "after_commit")
def _committed(session):
    for path in session.info.pop("berkas", {}).get("buang", ()):
        path.unlink(missing_ok=True)


@event.listens_for(db.session, "after_rollback")
def _rolled_back(session):
    for path in session.info.pop("berkas", {}).get("baru", ()):
        path.unlink(missing_ok=True)


def save_photo(upload):
    if not upload or not upload.filename:
        raise ValidationError({"file": "Pilih foto lebih dulu."})
    if upload.filename.rsplit(".", 1)[-1].lower() not in ("jpg", "jpeg", "png"):
        raise ValidationError({"file": "Gunakan foto JPG, JPEG, atau PNG."})
    content = upload.read(PHOTO_BYTES + 1)
    if len(content) > PHOTO_BYTES:
        raise ValidationError({"file": "Ukuran foto maksimal 3 MB."})
    try:
        image = Image.open(io.BytesIO(content), formats=("JPEG", "PNG"))
        if image.width * image.height > PHOTO_PIXELS:
            raise ValidationError({"file": "Resolusi foto terlalu besar."})
        if min(image.size) < 96:
            raise ValidationError({"file": "Foto terlalu kecil. Sisi terpendek minimal 96 piksel."})
        # Gambar ditulis ulang: metadata lokasi hilang dan isi yang menyamar sebagai foto tidak ikut tersimpan.
        image = ImageOps.exif_transpose(image)
        if image.mode in ("RGBA", "LA", "P"):
            image = image.convert("RGBA")
            image = Image.alpha_composite(Image.new("RGBA", image.size, "white"), image)
        image = ImageOps.fit(image.convert("RGB"), (PHOTO_SIDE, PHOTO_SIDE), Image.Resampling.LANCZOS)
    except ValidationError:
        raise
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        raise ValidationError({"file": "Berkas ini bukan foto JPG atau PNG yang valid."}) from None
    name = f"{secrets.token_hex(16)}.jpg"
    buffer = io.BytesIO()
    image.save(buffer, "JPEG", quality=88)
    write(folder("foto") / name, buffer.getvalue())
    return name


def clean_name(name):
    base = re.sub(r"[^\w.\- ()]+", "_", Path(name.replace("\\", "/")).name).strip(" .")
    return base[-120:] or "berkas"


def save_submission(assignment_id, upload):
    """Kembalikan (lokasi relatif, nama asli)."""
    name = clean_name(upload.filename)
    extension = name.rsplit(".", 1)[-1].lower() if "." in name else ""
    if extension not in SIGNATURES:
        raise ValidationError({"file": "Jenis berkas yang diterima: " + ", ".join(sorted(SIGNATURES)) + "."})
    content = upload.read(SUBMISSION_BYTES + 1)
    if len(content) > SUBMISSION_BYTES:
        raise ValidationError({"file": "Ukuran berkas maksimal 10 MB."})
    if not content:
        raise ValidationError({"file": "Berkas kosong."})
    if not content.startswith(SIGNATURES[extension]) or (SIGNATURES[extension] == b"" and b"\x00" in content):
        raise ValidationError({"file": f"Isi berkas tidak sesuai dengan jenis .{extension}."})
    if extension in ("docx", "xlsx", "pptx") and not zipfile.is_zipfile(io.BytesIO(content)):
        raise ValidationError({"file": f"Isi berkas tidak sesuai dengan jenis .{extension}."})
    relative = f"{assignment_id}/{secrets.token_hex(16)}.{extension}"
    folder("pengumpulan", str(assignment_id))
    write(folder("pengumpulan") / relative, content)
    return relative, name
