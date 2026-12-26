import logging

from flask import has_request_context, request
from flask_login import current_user

from ..extensions import db
from ..models import ActivityLog

logger = logging.getLogger("saas")


def record(category, action, description, actor=None):
    """Tambahkan catatan aktivitas ke transaksi yang sedang berjalan."""
    user_id, ip = None, None
    if has_request_context():
        ip = request.remote_addr
        if current_user.is_authenticated:
            user_id, actor = current_user.id, actor or current_user.username
    actor = actor or "sistem"
    db.session.add(ActivityLog(user_id=user_id, actor=actor[:80], category=category, action=action,
                               description=description[:500], ip_address=ip))
    logger.info("%s %s %s %s", category, action, actor, description)
