"""Konfigurasi aplikasi. Semua nilai sensitif dibaca dari environment."""
import os
from datetime import timedelta
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy.engine import URL

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


def _bool(name, default="false"):
    return os.getenv(name, default).strip().lower() in {"1", "true", "yes"}


def _database_url(name):
    return URL.create(
        "mysql+pymysql",
        username=os.getenv("DB_USER", "saas_user"),
        password=os.getenv("DB_PASSWORD") or None,
        host=os.getenv("DB_HOST", "127.0.0.1"),
        port=int(os.getenv("DB_PORT", "3306")),
        database=name,
        query={"charset": "utf8mb4"},
    )


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY")
    SQLALCHEMY_DATABASE_URI = _database_url(os.getenv("DB_NAME", "saas_db"))
    SQLALCHEMY_ENGINE_OPTIONS = {"pool_pre_ping": True, "pool_recycle": 1800}

    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    SESSION_COOKIE_SECURE = _bool("SESSION_COOKIE_SECURE")
    PERMANENT_SESSION_LIFETIME = timedelta(hours=8)
    WTF_CSRF_TIME_LIMIT = None  # Token berlaku selama sesi.
    MAX_CONTENT_LENGTH = 11 * 1024 * 1024  # Batas per jenis berkas diperiksa di services/storage.py dan services/tabular.py.

    SMTP_HOST = os.getenv("SMTP_HOST", "")
    SMTP_PORT = int(os.getenv("SMTP_PORT") or 587)
    SMTP_USER = os.getenv("SMTP_USER", "")
    SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
    SMTP_USE_TLS = _bool("SMTP_USE_TLS", "true")
    MAIL_FROM = os.getenv("MAIL_FROM", "")

    REPORT_DIR = BASE_DIR / "reports" / "daily"
    BACKUP_DIR = BASE_DIR / "backups"
    LOG_DIR = BASE_DIR / "logs"
    # Foto, pengumpulan tugas, dan berkas nilai. Tidak pernah disajikan langsung sebagai berkas statis.
    DATA_DIR = Path(os.getenv("DATA_DIR") or BASE_DIR / "data")


class TestConfig(Config):
    TESTING = True
    SECRET_KEY = "hanya-untuk-pengujian"
    SQLALCHEMY_DATABASE_URI = _database_url(os.getenv("TEST_DB_NAME", "saas_test"))
