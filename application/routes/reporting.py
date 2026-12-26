import re

from flask import Blueprint, current_app
from flask_login import current_user

from ..services import audit, dashboard, reports
from ..utils.api import MIME, download, endpoint
from ..utils.errors import NotFound
from ..utils.validation import Choice, Int

bp = Blueprint("reporting", __name__, url_prefix="/api")


@bp.get("/dashboard")
@endpoint("Ringkasan data aktual sesuai peran", "dashboard.read")
def overview():
    return dashboard.build(current_user)


@bp.get("/reports/<any(mahasiswa,dosen,nilai,presensi,alert,otomatisasi):kind>")
@endpoint("Mengunduh laporan. Dosen hanya nilai dan presensi", "reports.read",
          query={"format": Choice(("pdf", "xlsx"), required=True), "class_id": Int()})
def report(kind, args):
    content, filename = reports.export(kind, args["format"], current_user, args)
    return download(content, filename, MIME[args["format"]])


@bp.get("/reports/daily")
@endpoint("Daftar laporan harian buatan worker", "reports.all")
def daily():
    files = sorted(current_app.config["REPORT_DIR"].glob("laporan-harian-*.pdf"), reverse=True)[:60]
    return [{"name": path.name, "size": path.stat().st_size} for path in files]


@bp.get("/reports/daily/<name>")
@endpoint("Mengunduh laporan harian", "reports.all")
def daily_file(name):
    path = current_app.config["REPORT_DIR"] / name
    if not re.fullmatch(r"laporan-harian-\d{8}\.pdf", name) or not path.is_file():
        raise NotFound("Laporan tidak ditemukan.")
    audit.record("export", "unduh_laporan_harian", name)
    return download(path.read_bytes(), name, MIME["pdf"])
