from flask import Blueprint
from flask_login import current_user

from ..extensions import db
from ..models import ActivityLog
from ..models.system import LOG_CATEGORIES
from ..repositories.scope import search
from ..services import alerts, grading, settings
from ..utils.api import PAGE_QUERY, endpoint, paginate
from ..utils.errors import ValidationError
from ..utils.validation import Bool, Choice, Date, Dec, ListOf, Str
from . import serializers

bp = Blueprint("system", __name__, url_prefix="/api")

SCALES = {"items": ListOf({"letter": Str(required=True, max=3, pattern=r"[A-Za-z][+\-]?[A-Za-z]?", message="Gunakan huruf seperti A atau B+."),
                           "min_score": Dec(required=True, min=0, max=100), "is_passing": Bool(required=True)}, max=15)}
SETTINGS = {"items": ListOf({"key": Str(required=True, max=60), "value": Str(max=255)}, max=50)}


@bp.get("/logs")
@endpoint("Log aktivitas", "logs.read", query={**PAGE_QUERY, "category": Choice(LOG_CATEGORIES), "date": Date()})
def logs(args):
    query = search(db.select(ActivityLog), args["q"], ActivityLog.actor, ActivityLog.description, ActivityLog.action)
    if args["category"]:
        query = query.where(ActivityLog.category == args["category"])
    if args["date"]:
        query = query.where(db.func.date(ActivityLog.created_at) == args["date"])
    return paginate(query, args, serializers.log, {"id": ActivityLog.id}, "-id")


@bp.get("/settings")
@endpoint("Semua pengaturan dan kategori nilai", "settings.manage")
def read():
    return {"items": settings.describe(), "scales": [
        {"letter": scale.letter, "min_score": float(scale.min_score), "is_passing": scale.is_passing} for scale in settings.scales()]}


@bp.put("/settings")
@endpoint("Mengubah pengaturan. Bobot nilai hanya berlaku untuk kelas yang dibuat sesudahnya", "settings.manage", body=SETTINGS)
def update(data):
    if not data["items"]:
        raise ValidationError(message="Tidak ada pengaturan yang dikirim.")
    changed = settings.update({item["key"]: item["value"] for item in data["items"]}, current_user.id)
    if any(key.startswith("attendance.") for key in changed):
        alerts.check_attendance()  # Batas baru langsung berlaku pada alert yang terbuka.
    return {"changed": sorted(changed)}


@bp.put("/settings/grade-scales")
@endpoint("Mengganti kategori nilai dan menghitung ulang semester aktif", "settings.manage", body=SCALES)
def scales(data):
    settings.replace_scales(data["items"])
    return {"recalculated": grading.recalculate_active()}
