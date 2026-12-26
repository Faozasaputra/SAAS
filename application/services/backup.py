"""Backup dan pemulihan database tanpa program eksternal.

Berkas backup adalah ZIP berisi satu JSON per tabel, foto dan berkas tugas, serta manifest dengan checksum.
Isinya mencakup hash kata sandi, jadi simpan di folder yang aksesnya terbatas.
"""
import base64
import hashlib
import json
import zipfile
from datetime import date, datetime, time
from decimal import Decimal

from flask import current_app
from sqlalchemy import Date, DateTime, Numeric, Time, text

from ..extensions import db
from ..utils.clock import now
from . import settings, storage

FILE_AREAS = ("foto", "pengumpulan")


def _encode(value):
    if isinstance(value, (datetime, date, time)):
        return value.isoformat()
    if isinstance(value, Decimal):
        return str(value)
    if isinstance(value, bytes):
        return base64.b64encode(value).decode()
    raise TypeError(type(value).__name__)


def _decode(column, value):
    if value is None:
        return None
    if isinstance(column.type, DateTime):
        return datetime.fromisoformat(value)
    if isinstance(column.type, Date):
        return date.fromisoformat(value)
    if isinstance(column.type, Time):
        return time.fromisoformat(value)
    return Decimal(value) if isinstance(column.type, Numeric) else value


def _revision(connection):
    return connection.execute(text("SELECT version_num FROM alembic_version")).scalar()


def create():
    folder = current_app.config["BACKUP_DIR"]
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"saas-{now():%Y%m%d-%H%M%S}.zip"
    partial = path.with_suffix(".tmp")
    manifest = {"created_at": now().isoformat(), "tables": {}, "files": {}}
    # REPEATABLE READ memberi satu potret data yang konsisten untuk semua tabel.
    with db.engine.connect().execution_options(isolation_level="REPEATABLE READ") as connection, \
            zipfile.ZipFile(partial, "w", zipfile.ZIP_DEFLATED) as archive:
        manifest["revision"] = _revision(connection)
        for table in db.metadata.sorted_tables:
            rows = [dict(row) for row in connection.execute(table.select()).mappings()]
            content = json.dumps(rows, default=_encode, ensure_ascii=False).encode()
            archive.writestr(f"{table.name}.json", content)
            manifest["tables"][table.name] = {"rows": len(rows), "sha256": hashlib.sha256(content).hexdigest()}
        for area in FILE_AREAS:
            root = storage.folder(area)
            for item in sorted(path_ for path_ in root.rglob("*") if path_.is_file()):
                content, name = item.read_bytes(), f"files/{area}/{item.relative_to(root).as_posix()}"
                archive.writestr(name, content)
                manifest["files"][name] = hashlib.sha256(content).hexdigest()
        archive.writestr("manifest.json", json.dumps(manifest, indent=2))
    partial.replace(path)
    verify(path)
    removed = sorted(folder.glob("saas-*.zip"))[:-settings.get("system.backup_keep")]
    for old in removed:
        old.unlink()
    return path, sum(entry["rows"] for entry in manifest["tables"].values()), len(removed)


def verify(path):
    with zipfile.ZipFile(path) as archive:
        manifest = json.loads(archive.read("manifest.json"))
        for name, entry in manifest["tables"].items():
            if hashlib.sha256(archive.read(f"{name}.json")).hexdigest() != entry["sha256"]:
                raise ValueError(f"Checksum tabel {name} tidak cocok.")
        for name, checksum in manifest.get("files", {}).items():
            if hashlib.sha256(archive.read(name)).hexdigest() != checksum:
                raise ValueError(f"Checksum berkas {name} tidak cocok.")
    return manifest


def restore(path):
    """Ganti seluruh isi database dengan isi backup dalam satu transaksi, lalu kembalikan berkasnya."""
    manifest = verify(path)
    with db.engine.begin() as connection:
        if manifest["revision"] != _revision(connection):
            raise ValueError(f"Versi skema berbeda. Jalankan migrasi ke revisi {manifest['revision']} lebih dulu.")
        connection.execute(text("SET FOREIGN_KEY_CHECKS=0"))
        try:
            with zipfile.ZipFile(path) as archive:
                for table in reversed(db.metadata.sorted_tables):
                    connection.execute(table.delete())
                for table in db.metadata.sorted_tables:
                    rows = [{column.name: _decode(column, row[column.name]) for column in table.columns}
                            for row in json.loads(archive.read(f"{table.name}.json"))]
                    if rows:
                        connection.execute(table.insert(), rows)
        finally:
            connection.execute(text("SET FOREIGN_KEY_CHECKS=1"))
    with zipfile.ZipFile(path) as archive:
        for name in manifest.get("files", {}):
            _, area, relative = name.split("/", 2)
            target = (storage.folder(area) / relative).resolve()
            if area not in FILE_AREAS or storage.folder(area).resolve() not in target.parents:
                raise ValueError(f"Nama berkas {name} tidak sah.")
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(archive.read(name))
    return manifest
