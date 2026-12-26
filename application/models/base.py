from ..extensions import db
from ..utils.clock import now


class Timestamps:
    created_at = db.Column(db.DateTime, nullable=False, default=now)
    updated_at = db.Column(db.DateTime, nullable=False, default=now, onupdate=now)


def fk(target, nullable=False, ondelete="RESTRICT", **kwargs):
    return db.Column(db.Integer, db.ForeignKey(target, ondelete=ondelete), nullable=nullable, **kwargs)


def one_of(column, values, name):
    listed = ", ".join(f"'{value}'" for value in values)
    return db.CheckConstraint(f"{column} IN ({listed})", name=name)
