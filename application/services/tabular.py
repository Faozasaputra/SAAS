"""Membaca berkas Excel atau CSV menjadi tabel teks dengan batas ukuran."""
import csv
import io
import zipfile

import pandas as pd

from ..utils.errors import ValidationError

MAX_ROWS = 5000
MAX_BYTES = 5 * 1024 * 1024
MAX_UNPACKED = 40 * 1024 * 1024


def _excel(content, limit):
    with zipfile.ZipFile(io.BytesIO(content)) as archive:
        if "xl/workbook.xml" not in archive.namelist():
            raise zipfile.BadZipFile
        if sum(info.file_size for info in archive.infolist()) > MAX_UNPACKED:
            raise ValidationError({"file": "Isi berkas terlalu besar."})
    return pd.read_excel(io.BytesIO(content), dtype=str, keep_default_na=False, nrows=limit + 1, engine="openpyxl")


def _csv(content, limit):
    for encoding in ("utf-8-sig", "cp1252"):
        try:
            text = content.decode(encoding)
            break
        except UnicodeDecodeError:
            continue
    # Excel berbahasa Indonesia menulis CSV dengan titik koma karena koma dipakai untuk desimal.
    header = text.split("\n", 1)[0]
    separator = max(";,\t", key=header.count)
    return pd.read_csv(io.StringIO(text), sep=separator, dtype=str, keep_default_na=False, nrows=limit + 1, quoting=csv.QUOTE_MINIMAL)


def read(filename, content, extensions=("xlsx", "csv"), limit=MAX_ROWS):
    """Tabel teks tanpa baris kosong. Indeks 0 adalah baris kedua di berkas karena baris pertama berisi judul kolom."""
    extension = filename.rsplit(".", 1)[-1].lower()
    if extension not in extensions:
        raise ValidationError({"file": "Gunakan berkas " + " atau ".join(f".{name}" for name in extensions) + "."})
    if len(content) > MAX_BYTES:
        raise ValidationError({"file": "Ukuran berkas maksimal 5 MB."})
    try:
        frame = (_excel if extension == "xlsx" else _csv)(content, limit)
    except ValidationError:
        raise
    except Exception:
        raise ValidationError({"file": "Berkas tidak bisa dibaca. Pastikan isinya tabel Excel atau CSV yang valid."}) from None
    frame.columns = [str(column).strip() for column in frame.columns]
    if frame.columns.duplicated().any():
        raise ValidationError({"file": "Ada judul kolom yang sama."})
    frame = frame.map(lambda cell: str(cell).strip())
    frame = frame[(frame != "").any(axis=1)]
    if frame.empty:
        raise ValidationError({"file": "Berkas tidak berisi data."})
    if len(frame) > limit:
        raise ValidationError({"file": f"Maksimal {limit} baris per berkas."})
    return frame
