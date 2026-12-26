"""Alert dan notifikasi."""
from flask import Blueprint
from flask_login import current_user

from ..extensions import db
from ..models import Alert, Notification
from ..models.messaging import ALERT_STATUS, CATEGORIES, DELIVERY_STATUS, PRIORITIES
from ..repositories import scope
from ..services import alerts, mailer, notifications, settings
from ..utils.api import PAGE_QUERY, endpoint, paginate
from ..utils.clock import now
from ..utils.errors import ValidationError
from ..utils.validation import Bool, Choice, Int, ListOf, Str
from . import serializers

bp = Blueprint("communication", __name__, url_prefix="/api")


def find_alert(alert_id):
    return scope.get(scope.alerts(current_user), Alert, alert_id, "Alert tidak ditemukan.")


def inbox():
    return db.select(Notification).where(Notification.user_id == current_user.id, Notification.channel == "in_app")


@bp.get("/alerts")
@endpoint("Daftar dan riwayat alert sesuai cakupan peran", "alerts.read",
          query={**PAGE_QUERY, "status": Choice(ALERT_STATUS), "priority": Choice(PRIORITIES), "open": Bool()})
def alert_list(args):
    query = scope.search(scope.alerts(current_user), args["q"], Alert.title, Alert.message)
    for name in ("status", "priority"):
        if args[name]:
            query = query.where(getattr(Alert, name) == args[name])
    if args["open"] is not None:
        query = query.where(Alert.open_key.isnot(None) if args["open"] else Alert.open_key.is_(None))
    return paginate(query, args, serializers.alert, {"created_at": Alert.created_at, "last_seen_at": Alert.last_seen_at}, "-created_at")


@bp.get("/alerts/<int:alert_id>")
@endpoint("Detail alert", "alerts.read")
def alert(alert_id):
    return serializers.alert(find_alert(alert_id))


@bp.post("/alerts/<int:alert_id>/acknowledge")
@endpoint("Menandai alert sudah diketahui", "alerts.manage")
def acknowledge(alert_id):
    item = find_alert(alert_id)
    alerts.acknowledge(item)
    return serializers.alert(item)


@bp.post("/alerts/<int:alert_id>/resolve")
@endpoint("Menyelesaikan alert", "alerts.manage", body={"note": Str(max=255)})
def resolve(alert_id, data):
    item = find_alert(alert_id)
    alerts.resolve(item, data["note"])
    return serializers.alert(item)


@bp.get("/notifications")
@endpoint("Notifikasi milik pengguna saat ini, terbaru lebih dulu", "notifications.read",
          query={**PAGE_QUERY, "unread": Bool(), "category": Choice(CATEGORIES), "priority": Choice(PRIORITIES)})
def own(args):
    query = scope.search(inbox(), args["q"], Notification.title, Notification.body, Notification.source)
    if args["unread"] is not None:
        query = query.where(Notification.read_at.is_(None) if args["unread"] else Notification.read_at.isnot(None))
    for name in ("category", "priority"):
        if args[name]:
            query = query.where(getattr(Notification, name) == args[name])
    rows, meta = paginate(query, args, serializers.notification, {"created_at": Notification.created_at, "id": Notification.id}, "-id")
    total, unread = db.session.execute(inbox().with_only_columns(
        db.func.count(Notification.id), db.func.count(db.case((Notification.read_at.is_(None), 1))))).one()
    return rows, {**meta, "counts": {"all": total, "unread": unread, "read": total - unread}}


@bp.get("/notifications/poll")
@endpoint("Notifikasi baru sejak id tertentu untuk alarm browser", "notifications.read", query={"after": Int(min=0, default=0)})
def poll(args):
    unread = db.session.scalar(db.select(db.func.count()).select_from(inbox().where(Notification.read_at.is_(None)).subquery()))
    fresh = db.session.scalars(inbox().where(Notification.id > args["after"], Notification.read_at.is_(None))
                               .order_by(Notification.id.desc()).limit(5)).all()
    return {"unread": unread, "items": [serializers.notification(item) for item in fresh],
            "interval": settings.get("notify.poll_seconds"), "alarm_priority": settings.get("notify.alarm_priority")}


@bp.put("/notifications/<int:notification_id>")
@endpoint("Menandai satu notifikasi sudah atau belum dibaca", "notifications.read", body={"read": Bool(required=True)})
def mark(notification_id, data):
    item = scope.get(inbox(), Notification, notification_id, "Notifikasi tidak ditemukan.")
    item.read_at = (item.read_at or now()) if data["read"] else None
    return serializers.notification(item)


@bp.delete("/notifications/<int:notification_id>")
@endpoint("Menghapus satu notifikasi", "notifications.read")
def remove(notification_id):
    db.session.delete(scope.get(inbox(), Notification, notification_id, "Notifikasi tidak ditemukan."))
    return {"deleted": 1}


@bp.post("/notifications/bulk")
@endpoint("Membaca atau menghapus beberapa atau semua notifikasi sendiri", "notifications.read", body={
    "action": Choice(("read", "unread", "delete"), required=True), "all": Bool(default=False), "items": ListOf({"id": Int(required=True)}, required=False)})
def bulk(data):
    """all dan items tidak boleh kosong bersamaan, supaya permintaan yang keliru tidak menghapus semuanya."""
    if not data["all"] and not data["items"]:
        raise ValidationError({"items": "Pilih minimal satu notifikasi."})
    condition = [Notification.user_id == current_user.id, Notification.channel == "in_app"]
    if not data["all"]:
        condition.append(Notification.id.in_([item["id"] for item in data["items"]]))
    if data["action"] == "delete":
        statement = db.delete(Notification).where(*condition)
    elif data["action"] == "read":
        statement = db.update(Notification).where(*condition, Notification.read_at.is_(None)).values(read_at=now())
    else:
        statement = db.update(Notification).where(*condition).values(read_at=None)
    return {"changed": db.session.execute(statement.execution_options(synchronize_session=False)).rowcount}


@bp.get("/notifications/deliveries")
@endpoint("Riwayat pengiriman email", "notifications.manage", query={**PAGE_QUERY, "status": Choice(DELIVERY_STATUS)})
def deliveries(args):
    query = scope.search(db.select(Notification).where(Notification.channel == "email"), args["q"], Notification.recipient, Notification.title)
    if args["status"]:
        query = query.where(Notification.status == args["status"])
    data, meta = paginate(query, args, serializers.delivery, {"created_at": Notification.created_at}, "-created_at")
    return data, {**meta, "smtp_configured": mailer.is_configured()}


@bp.get("/notifications/deliveries/<int:notification_id>")
@endpoint("Percobaan pengiriman satu email", "notifications.manage")
def attempts(notification_id):
    item = scope.get(db.select(Notification).where(Notification.channel == "email"), Notification, notification_id)
    return {**serializers.delivery(item), "body": item.body, "logs": [
        {"attempt": log.attempt, "status": log.status, "error": log.error, "at": serializers.stamp(log.created_at)} for log in item.logs]}


@bp.post("/notifications/deliveries/<int:notification_id>/retry")
@endpoint("Memasukkan email gagal ke antrean lagi", "notifications.manage")
def retry(notification_id):
    item = scope.get(db.select(Notification).where(Notification.channel == "email"), Notification, notification_id)
    notifications.requeue(item)
    return serializers.delivery(item)
