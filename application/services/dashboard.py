"""Isi dashboard. Bagian bersama dulu, lalu bagian khusus administrator, dosen, dan mahasiswa."""
from sqlalchemy import case, func, select

from ..extensions import db
from ..models import (ActivityLog, Alert, Assignment, AutomationJob, AutomationLog, Class, Course, Enrollment, Grade, Lecturer, Meeting,
                      Notification, Semester, Student, Submission)
from ..permissions import ADMIN, LECTURER, STUDENT
from ..repositories import scope, summary
from ..utils.clock import now, today
from . import attendance, automation, grading, settings


def _count(query):
    return db.session.scalar(select(func.count()).select_from(query.subquery()))


def build(user):
    ids = scope.class_ids(user)
    semester = db.session.scalar(select(Semester).where(Semester.is_active.is_(True)))
    own_id = (user.student.id if user.student else 0) if user.role == STUDENT else None
    recap = attendance.recap(class_ids=ids, student_id=own_id, active_only=True)
    data = {
        "role": user.role, "semester": semester.name if semester else None,
        "threshold": float(settings.get("attendance.threshold")),
        "attendance": {
            "average": attendance.percentage(sum(row["present"] for row in recap), sum(row["held"] for row in recap)),
            "at_risk": sum(1 for row in recap if row["risk"]),
            "classes": _by_class(recap),
            "trend": [{"meeting": number, "percent": attendance.percentage(present, total)}
                      for number, present, total in summary.meeting_trend(attendance.counted_status(), ids, own_id)],
        },
        "grades": _grades(ids, own_id),
        "alerts": _alerts(user),
        "counts": {"classes": _count(scope.classes(user).join(Semester).where(Semester.is_active.is_(True)))},
    }
    {ADMIN: _admin, LECTURER: _lecturer, STUDENT: _student}[user.role](user, data, ids, own_id)
    return data


def _by_class(recap):
    groups = {}
    for row in recap:
        group = groups.setdefault(row["class_id"], {"id": row["class_id"], "label": row["class_label"], "short": row["class_short"], "held": 0, "present": 0, "risk": 0})
        group["held"] += row["held"]
        group["present"] += row["present"]
        group["risk"] += 1 if row["risk"] else 0
    return sorted(({"id": g["id"], "label": g["label"], "short": g["short"], "risk": g["risk"], "held": g["held"], "present": g["present"],
                    "percent": attendance.percentage(g["present"], g["held"]), "zone": attendance.zone(g["present"], g["held"])}
                   for g in groups.values()), key=lambda group: group["label"])


def _active(query, ids):
    query = query.where(Semester.is_active.is_(True))
    return query if ids is None else query.where(Class.id.in_(ids))


def _grades(ids, student_id):
    base = _active(select(Grade).join(Enrollment).join(Class).join(Semester), ids).where(Grade.final_score.isnot(None))
    if student_id is not None:
        base = base.where(Enrollment.student_id == student_id)
    rows = db.session.scalars(base.options(db.joinedload(Grade.enrollment).joinedload(Enrollment.klass).joinedload(Class.course))).all()
    groups = {}
    for row in rows:
        groups.setdefault(row.enrollment.klass, []).append(row.final_score)
    return {"total": len(rows), "passed": sum(1 for row in rows if row.is_passed), "average": _mean([row.final_score for row in rows]),
            "letters": [{"letter": scale.letter, "count": sum(1 for row in rows if row.letter == scale.letter)} for scale in settings.scales()],
            "classes": sorted(({"id": klass.id, "label": klass.label, "short": f"{klass.course.code} {klass.code}", "average": _mean(scores), "total": len(scores)}
                               for klass, scores in groups.items()), key=lambda item: -item["average"])}


def _mean(values):
    return float(sum(values) / len(values)) if values else None


def _alerts(user):
    opened = scope.alerts(user).where(Alert.open_key.isnot(None))
    counts = {name: _count(opened.where(Alert.priority == name)) for name in ("critical", "warning", "information")}
    order = case({"critical": 0, "warning": 1}, value=Alert.priority, else_=2)
    latest = db.session.scalars(opened.order_by(order, Alert.id.desc()).limit(5)).all()
    return {"counts": counts, "latest": [{"id": a.id, "title": a.title, "message": a.message, "priority": a.priority, "status": a.status,
                                          "at": a.created_at.isoformat()} for a in latest]}


# --- Administrator -----------------------------------------------------------------------------------------------

def _admin(user, data, ids, own_id):
    data["counts"].update(
        students=_count(select(Student.id).where(Student.status == "aktif")), lecturers=_count(select(Lecturer.id).where(Lecturer.status == "aktif")),
        courses=_count(select(Course.id).where(Course.is_active.is_(True))))
    data["email"] = dict(db.session.execute(select(Notification.status, func.count()).where(
        Notification.channel == "email").group_by(Notification.status)).all())
    data["automation"] = _automation()
    data["activities"] = [{"at": log.created_at.isoformat(), "actor": log.actor, "text": log.description, "category": log.category}
                          for log in db.session.scalars(select(ActivityLog).order_by(ActivityLog.id.desc()).limit(7))]


def _automation():
    latest = select(AutomationLog.job_id, func.max(AutomationLog.id).label("id")).where(
        AutomationLog.status != "queued").group_by(AutomationLog.job_id).subquery()
    rows = db.session.execute(select(AutomationJob, AutomationLog).outerjoin(latest, latest.c.job_id == AutomationJob.id)
                              .outerjoin(AutomationLog, AutomationLog.id == latest.c.id).order_by(AutomationJob.id))
    midnight = now().replace(hour=0, minute=0, second=0)
    return {
        "worker": automation.worker_status(),
        "today": dict(db.session.execute(select(AutomationLog.status, func.count()).where(
            AutomationLog.created_at >= midnight).group_by(AutomationLog.status)).all()),
        "jobs": [{"name": job.name, "enabled": job.is_enabled, "status": log.status if log else None,
                  "last": log.started_at.isoformat() if log and log.started_at else None,
                  "next": job.next_run_at.isoformat() if job.next_run_at else None} for job, log in rows],
    }


# --- Dosen dan mahasiswa -----------------------------------------------------------------------------------------

def _schedule(ids, limit):
    """Pertemuan mulai hari ini, urut tanggal."""
    rows = db.session.scalars(_active(select(Meeting).join(Class).join(Semester), ids).where(Meeting.status == "terjadwal", Meeting.date >= today())
                              .order_by(Meeting.date, Class.schedule, Meeting.id).limit(limit))
    return [_meeting(item) for item in rows]


def _meeting(item):
    return {"id": item.id, "class_id": item.class_id, "class_label": item.klass.label, "number": item.number, "date": item.date.isoformat(),
            "topic": item.topic, "schedule": item.klass.schedule, "room": item.klass.room}


def _lecturer(user, data, ids, own_id):
    pending = (_active(select(Assignment, func.count(Submission.id)).join(Submission).join(Meeting, Meeting.id == Assignment.meeting_id)
                       .join(Class, Class.id == Meeting.class_id).join(Semester), ids)
               .where(Submission.submitted_at.isnot(None), Submission.score.is_(None)).group_by(Assignment.id).order_by(Assignment.due_at))
    review = [{"id": item.id, "title": item.title, "class_label": item.meeting.klass.label, "waiting": total, "due_at": item.due_at.isoformat()}
              for item, total in db.session.execute(pending)]
    unfinished = _active(select(Meeting).join(Class).join(Semester), ids).where(Meeting.status == "terjadwal", Meeting.date < today())
    courses = _active(select(Class.course_id).join(Semester), ids).distinct()
    data["counts"].update(students=_count(scope.students(user).where(Student.status == "aktif")), courses=_count(courses),
                          review=sum(item["waiting"] for item in review), unfinished=_count(unfinished))
    data["review"] = review[:6]
    data["unfinished"] = [_meeting(item) for item in db.session.scalars(unfinished.order_by(Meeting.date).limit(6))]
    data["schedule"] = _schedule(ids, 6)


def _student(user, data, ids, own_id):
    enrollments = db.session.scalars(scope.enrollments(user).join(Class).join(Semester).where(Semester.is_active.is_(True))
                                     .options(db.joinedload(Enrollment.grade), db.joinedload(Enrollment.klass).joinedload(Class.course))).all()
    _, details = grading.rows(enrollments)
    presence = {item["id"]: item for item in data["attendance"]["classes"]}
    data["courses"] = sorted(({
        "id": e.class_id, "label": e.klass.label, "schedule": e.klass.schedule, "room": e.klass.room, "lecturer": e.klass.lecturer.name,
        "final_score": float(e.grade.final_score) if e.grade and e.grade.final_score is not None else None,
        "letter": e.grade.letter if e.grade else None, "is_passed": e.grade.is_passed if e.grade else None,
        "assessed": float(detail["assessed"]), "missing": detail["missing"],
        **{key: presence.get(e.class_id, {}).get(key) for key in ("percent", "zone", "held", "present")},
    } for e, detail in details), key=lambda item: item["label"])
    rows = db.session.execute(
        select(Assignment, Submission).join(Meeting, Meeting.id == Assignment.meeting_id).join(Class, Class.id == Meeting.class_id).join(Semester)
        .join(Enrollment, Enrollment.class_id == Class.id)
        .outerjoin(Submission, db.and_(Submission.assignment_id == Assignment.id, Submission.enrollment_id == Enrollment.id))
        .where(Semester.is_active.is_(True), Enrollment.student_id == own_id, Assignment.status != "draf").order_by(Assignment.due_at)).all()
    moment = now()
    open_items = [(a, s) for a, s in rows if a.status == "aktif" and not (s and (s.submitted_at or s.score is not None))]
    submitted = sum(1 for _, s in rows if s and (s.submitted_at or s.score is not None))
    data["counts"].update(courses=len({e.klass.course_id for e in enrollments}), open=len(open_items), submitted=submitted, assignments=len(rows))
    data["assignments"] = [{"id": a.id, "title": a.title, "class_label": a.meeting.klass.label, "due_at": a.due_at.isoformat(), "late": a.due_at < moment}
                           for a, _ in open_items[:6]]
    data["schedule"] = _schedule(ids, 6)
