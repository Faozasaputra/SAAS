"""Satu sumber waktu untuk web dan worker.

Database menyimpan waktu lokal Asia/Jakarta tanpa offset, karena sistem melayani
satu kampus dalam satu zona waktu.
"""
from datetime import datetime
from zoneinfo import ZoneInfo

TIMEZONE = ZoneInfo("Asia/Jakarta")


def now():
    return datetime.now(TIMEZONE).replace(tzinfo=None, microsecond=0)


def today():
    return now().date()


def semester_number(entry_year, start):
    """Semester tempuh dengan aturan: mahasiswa masuk pada semester ganjil yang dimulai Juli atau sesudahnya.

    None bila angkatan tidak cocok dengan semester aktif.
    """
    number = (start.year - entry_year) * 2 + (1 if start.month >= 7 else 0)
    return number if number >= 1 else None
