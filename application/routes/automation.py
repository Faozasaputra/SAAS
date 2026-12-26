import os
import time

from flask import Blueprint, request
from flask_login import current_user

from ..extensions import db
from ..models import AutomationJob, AutomationLog, Import
from ..models.automation import RUN_STATUS
from ..repositories.scope import get, imports
from ..services import audit, automation, storage, tabular
from ..utils.api import PAGE_QUERY, endpoint, paginate
from ..utils.clock import now
from ..utils.errors import Conflict, ValidationError
from ..utils.validation import Bool, Choice, Int, Str
from . import serializers

bp = Blueprint("automation", __name__, url_prefix="/api/automation")

JOB = {"is_enabled": Bool(required=True), "run_time": Str(pattern=r"([01]\d|2[0-3]):[0-5]\d", message="Format jam harus HH:MM."),
       "interval_minutes": Int(min=1, max=1440), "max_retries": Int(required=True, min=0, max=10),
       "retry_delay_seconds": Int(required=True, min=5, max=3600)}


@bp.get("")
@endpoint("Status worker dan daftar job", "automation.manage")
def overview():
    jobs = db.session.scalars(db.select(AutomationJob).order_by(AutomationJob.id)).all()
    return {"worker": automation.worker_status(), "jobs": [serializers.job(job) for job in jobs]}


@bp.put("/jobs/<int:job_id>")
@endpoint("Mengubah jadwal dan kebijakan retry", "automation.manage", body=JOB)
def update(job_id, data):
    job = get(db.select(AutomationJob), AutomationJob, job_id)
    automation.update_job(job, data)
    return serializers.job(job)


@bp.post("/jobs/<int:job_id>/run")
@endpoint("Meminta worker menjalankan job sekarang", "automation.manage", status=202)
def run(job_id):
    return serializers.run(automation.queue(get(db.select(AutomationJob), AutomationJob, job_id), current_user.id))


@bp.get("/runs")
@endpoint("Riwayat eksekusi", "automation.manage", query={**PAGE_QUERY, "job_id": Int(), "status": Choice(RUN_STATUS)})
def runs(args):
    query = db.select(AutomationLog).options(db.joinedload(AutomationLog.job))
    for name in ("job_id", "status"):
        if args[name]:
            query = query.where(getattr(AutomationLog, name) == args[name])
    return paginate(query, args, serializers.run, {"id": AutomationLog.id}, "-id")


@bp.get("/files")
@endpoint("Riwayat berkas nilai dan presensi", "automation.manage", query=PAGE_QUERY)
def files(args):
    rows, meta = paginate(imports(current_user).where(Import.status != "validated"), args, serializers.imported, {"id": Import.id}, "-id")
    inbox = storage.folder("masuk")
    return rows, {**meta, "folder": str(inbox), "waiting": sorted(path.name for path in inbox.iterdir() if path.is_file() and not path.name.startswith("."))[:20]}


@bp.post("/files")
@endpoint("Menaruh berkas nilai atau presensi di folder masuk untuk diproses worker (multipart, field file)", "automation.manage", status=202)
def add_file():
    upload = request.files.get("file")
    if not upload or not upload.filename:
        raise ValidationError({"file": "Pilih berkas Excel atau CSV."})
    name, content = storage.clean_name(upload.filename), upload.read()
    frame = tabular.read(name, content)  # Berkas yang tidak terbaca ditolak sekarang, bukan menunggu worker.
    path = storage.folder("masuk") / name
    if path.exists():
        path = path.with_name(f"{now():%H%M%S}-{name}")
    partial = path.with_name(f".{path.name}")  # Nama sementara supaya worker tidak membaca berkas setengah jadi.
    partial.write_bytes(content)
    os.utime(partial, (time.time() - 60,) * 2)  # Isinya sudah lengkap, jadi worker tidak perlu menunggu.
    partial.replace(path)
    job = db.session.scalar(db.select(AutomationJob).where(AutomationJob.code == "file_import"))
    try:
        automation.queue(job, current_user.id)
    except Conflict:
        pass  # Permintaan sebelumnya masih menunggu dan akan ikut memproses berkas ini.
    audit.record("import", "berkas_masuk", f"{path.name} berisi {len(frame)} baris menunggu worker")
    return {"filename": path.name, "rows": len(frame)}
