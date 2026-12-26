"""Memperbarui database versi lama ke versi kode saat ini. Dipanggil oleh UPDATE.bat.

Sebelum mengubah skema, seluruh isi database disalin ke berkas .sql yang bisa dipulihkan lewat phpMyAdmin atau mysql.
"""
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from alembic.runtime.migration import MigrationContext  # noqa: E402
from alembic.script import ScriptDirectory  # noqa: E402
from flask_migrate import upgrade  # noqa: E402
from sqlalchemy import text  # noqa: E402
from sqlalchemy.exc import SQLAlchemyError  # noqa: E402

from application import create_app  # noqa: E402
from application.commands import init_data  # noqa: E402
from application.extensions import db  # noqa: E402


def still_running(connection):
    """Worker memegang kunci MySQL. Web dikenali dari alamat healthz."""
    if connection.execute(text("SELECT IS_USED_LOCK(:name)"), {"name": f"saas_worker:{db.engine.url.database}"}).scalar():
        return "Worker SAAS masih berjalan."
    try:
        urllib.request.urlopen(f"http://127.0.0.1:{os.getenv('APP_PORT', '5000')}/healthz", timeout=2)
        return "Web SAAS masih berjalan."
    except (urllib.error.URLError, OSError):
        return None


def dump(path):
    raw = db.engine.raw_connection()
    try:
        cursor = raw.cursor()
        cursor.execute("START TRANSACTION WITH CONSISTENT SNAPSHOT")
        cursor.execute("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'")
        tables, total = [row[0] for row in cursor.fetchall()], 0
        with open(path, "w", encoding="utf-8", newline="\n") as target:
            target.write("SET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS=0;\n")
            for table in tables:
                cursor.execute(f"SHOW CREATE TABLE `{table}`")
                target.write(f"DROP TABLE IF EXISTS `{table}`;\n{cursor.fetchone()[1]};\n")
                cursor.execute(f"SELECT * FROM `{table}`")
                for row in cursor.fetchall():
                    target.write(f"INSERT INTO `{table}` VALUES ({', '.join(raw.driver_connection.escape(value) if value is not None else 'NULL' for value in row)});\n")
                    total += 1
            target.write("SET FOREIGN_KEY_CHECKS=1;\n")
        return len(tables), total
    finally:
        raw.rollback()
        raw.close()


def main():
    app = create_app()
    with app.app_context():
        folder = str(ROOT / "database" / "migrations")
        try:
            with db.engine.connect() as connection:
                current = MigrationContext.configure(connection).get_current_revision()
                busy = still_running(connection)
        except SQLAlchemyError as error:
            print("Database tidak terhubung. Nyalakan MySQL, lalu ulangi.", getattr(error, "orig", error))
            return 1
        if busy:
            print(busy, "Tutup jendela web dan worker, lalu jalankan UPDATE.bat lagi.")
            return 1
        if current is None:
            print("Database belum pernah disiapkan. Jalankan SETUP.bat.")
            return 1
        if current != ScriptDirectory(folder).get_current_head():
            app.config["BACKUP_DIR"].mkdir(parents=True, exist_ok=True)
            path = app.config["BACKUP_DIR"] / f"sebelum-pembaruan-{datetime.now():%Y%m%d-%H%M%S}.sql"
            tables, rows = dump(path)
            print(f"Salinan database lama: {path} ({tables} tabel, {rows} baris).")
            upgrade(directory=folder)
        init_data()
    print("Database sudah sesuai versi terbaru. Jalankan START.bat.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
