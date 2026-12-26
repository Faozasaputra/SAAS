def stamp(value):
    return value.isoformat() if value else None


def number(value):
    return None if value is None else float(value)


def photo(account):
    """Alamat foto. Nama berkas ikut di alamat supaya browser langsung mengambil foto yang baru."""
    return f"/api/photos/{account.id}?v={account.photo[:12]}" if account and account.photo else None


def user(item):
    return {"id": item.id, "username": item.username, "full_name": item.full_name, "email": item.email, "role": item.role,
            "is_enabled": item.is_enabled, "must_change_password": item.must_change_password, "photo": photo(item),
            "last_login_at": stamp(item.last_login_at)}


def student(item):
    return {"id": item.id, "nim": item.nim, "name": item.name, "email": item.email, "phone": item.phone,
            "program": item.program, "entry_year": item.entry_year, "status": item.status, "has_account": item.user_id is not None, "photo": photo(item.user)}


def lecturer(item):
    return {"id": item.id, "nidn": item.nidn, "name": item.name, "email": item.email, "phone": item.phone,
            "program": item.program, "status": item.status, "has_account": item.user_id is not None, "photo": photo(item.user)}


def course(item):
    return {"id": item.id, "code": item.code, "name": item.name, "credits": item.credits, "is_active": item.is_active,
            "lecturers": sorted({klass.lecturer.name for klass in item.classes if klass.semester.is_active})}


def semester(item):
    return {"id": item.id, "code": item.code, "name": item.name, "start_date": item.start_date.isoformat(),
            "end_date": item.end_date.isoformat(), "is_active": item.is_active}


def klass(item, members=None):
    return {"id": item.id, "code": item.code, "label": item.label, "course_id": item.course_id, "course_code": item.course.code,
            "course_name": item.course.name, "credits": item.course.credits, "semester_id": item.semester_id,
            "semester_name": item.semester.name, "semester_active": item.semester.is_active, "lecturer_id": item.lecturer_id,
            "lecturer_name": item.lecturer.name, "room": item.room, "schedule": item.schedule, "capacity": item.capacity,
            "members": len(item.enrollments) if members is None else members}


def meeting(item):
    return {"id": item.id, "class_id": item.class_id, "number": item.number, "date": item.date.isoformat(),
            "topic": item.topic, "description": item.description, "status": item.status}


def component(item):
    return {"id": item.id, "name": item.name, "kind": item.kind, "weight": number(item.weight), "from_assignments": bool(item.assignments),
            "planned": number(sum(assignment.weight for assignment in item.assignments))}


def grade(enrollment, detail):
    item = enrollment.grade
    return {"enrollment_id": enrollment.id, "student_id": enrollment.student_id, "nim": enrollment.student.nim,
            "name": enrollment.student.name, "photo": photo(enrollment.student.user), "class_id": enrollment.class_id, "class_label": enrollment.klass.label,
            "semester_name": enrollment.klass.semester.name, "credits": enrollment.klass.course.credits,
            "scores": {str(key): number(value) for key, value in detail["scores"].items()}, "assessed": number(detail["assessed"]),
            "missing": detail["missing"], "final_score": number(getattr(item, "final_score", None)),
            "letter": getattr(item, "letter", None), "is_passed": getattr(item, "is_passed", None)}


def presence(row):
    return {**{key: value for key, value in row.items() if key != "user"}, "photo": photo(row["user"])}


def assignment(item):
    klass = item.meeting.klass
    return {"id": item.id, "title": item.title, "description": item.description, "kind": item.kind, "status": item.status, "weight": number(item.weight),
            "component_id": item.component_id, "component_name": item.component.name if item.component else None, "due_at": stamp(item.due_at),
            "allow_late": item.allow_late, "published_at": stamp(item.published_at), "meeting_id": item.meeting_id, "meeting_number": item.meeting.number,
            "class_id": klass.id, "class_label": klass.label}


def submission(row, due_at):
    if row is None:
        return None
    return {"id": row.id, "answer": row.answer, "link": row.link, "file_name": row.file_name, "submitted_at": stamp(row.submitted_at),
            "late": bool(row.submitted_at and row.submitted_at > due_at), "score": number(row.score), "feedback": row.feedback, "graded_at": stamp(row.graded_at)}


def imported(item):
    return {"id": item.id, "kind": item.kind, "source": item.source, "filename": item.filename, "status": item.status, "total_rows": item.total_rows,
            "valid_rows": item.valid_rows, "errors": (item.errors or [])[:100], "class_id": item.class_id,
            "class_label": item.klass.label if item.klass else None, "report": item.report, "created_at": stamp(item.created_at),
            "user": item.user.full_name if item.user else None}


def alert(item):
    return {"id": item.id, "rule": item.rule, "priority": item.priority, "status": item.status, "title": item.title,
            "message": item.message, "class_id": item.class_id, "class_label": item.klass.label if item.klass else None,
            "occurrences": item.occurrences, "created_at": stamp(item.created_at), "last_seen_at": stamp(item.last_seen_at),
            "acknowledged_by": item.acknowledger.full_name if item.acknowledger else None,
            "acknowledged_at": stamp(item.acknowledged_at),
            "resolved_by": item.resolver.full_name if item.resolver else None,
            "resolved_at": stamp(item.resolved_at), "resolution_note": item.resolution_note}


def notification(item):
    return {"id": item.id, "priority": item.priority, "title": item.title, "body": item.body, "link": item.link,
            "category": item.category, "source": item.source, "created_at": stamp(item.created_at), "read_at": stamp(item.read_at)}


def delivery(item):
    return {"id": item.id, "recipient": item.recipient, "title": item.title, "status": item.status, "attempts": item.attempts,
            "created_at": stamp(item.created_at), "sent_at": stamp(item.sent_at), "next_attempt_at": stamp(item.next_attempt_at),
            "last_error": item.last_error}


def job(item):
    return {"id": item.id, "code": item.code, "name": item.name, "description": item.description, "schedule_type": item.schedule_type,
            "run_time": item.run_time, "interval_minutes": item.interval_minutes, "is_enabled": item.is_enabled,
            "max_retries": item.max_retries, "retry_delay_seconds": item.retry_delay_seconds, "next_run_at": stamp(item.next_run_at)}


def run(item):
    return {"id": item.id, "job_id": item.job_id, "job_name": item.job.name, "trigger": item.trigger_type, "attempt": item.attempt,
            "status": item.status, "created_at": stamp(item.created_at), "started_at": stamp(item.started_at),
            "finished_at": stamp(item.finished_at), "duration_ms": item.duration_ms, "summary": item.summary, "error": item.error,
            "requested_by": item.requester.full_name if item.requester else None}


def log(item):
    return {"id": item.id, "created_at": stamp(item.created_at), "actor": item.actor, "category": item.category,
            "action": item.action, "description": item.description, "ip_address": item.ip_address}
