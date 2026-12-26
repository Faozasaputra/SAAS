"""Tugas per pertemuan: pembuatan, pengumpulan, dan penilaian."""
from datetime import timedelta
from decimal import Decimal
from urllib.parse import urlsplit

from flask_login import current_user

from ..extensions import db
from ..models import Assignment, Class, ComponentScore, Enrollment, Meeting, Semester, Student, Submission
from ..utils.clock import now
from ..utils.errors import AppError, Conflict, ValidationError
from . import alerts, audit, grading, notifications, storage

DUE_FORMAT = "%d-%m-%Y pukul %H.%M"


def _points(value):
    return f"{value.normalize():f}".replace(".", ",")


def save(meeting, data, item=None):
    klass, errors = meeting.klass, {}
    component = next((c for c in klass.components if c.id == data["component_id"]), None)
    weight = data["weight"] or Decimal(0)
    if data["component_id"] and component is None:
        errors["component_id"] = "Komponen tidak ditemukan di kelas ini."
    if component and not weight:
        errors["weight"] = "Isi bobot tugas terhadap nilai akhir."
    if not component and weight:
        errors["component_id"] = "Pilih komponen penilaian untuk tugas berbobot."
    if meeting.status == "batal":
        errors["meeting_id"] = "Pertemuan ini dibatalkan."
    if errors:
        raise ValidationError(errors)
    db.session.execute(db.select(Class.id).where(Class.id == klass.id).with_for_update())
    if component:
        others = [a for a in component.assignments if item is None or a.id != item.id]
        room = component.weight - sum((a.weight for a in others), Decimal(0))
        if weight > room:
            raise ValidationError({"weight": f"Sisa bobot {component.name} tinggal {_points(room)}%."})
        if not others and (item is None or item.component_id != component.id) and db.session.scalar(
                db.select(ComponentScore.id).where(ComponentScore.component_id == component.id).limit(1)):
            raise Conflict(f"{component.name} sudah berisi nilai yang diketik langsung. Kosongkan nilainya atau buat komponen lain agar tidak dihitung dua kali.")
    publishing = data["status"] == "aktif" and (item is None or item.published_at is None)
    if publishing and data["due_at"] <= now():
        raise ValidationError({"due_at": "Batas waktu harus setelah sekarang."})
    if item is not None:
        if item.published_at and data["status"] == "draf" and _collected(item):
            raise Conflict("Tugas ini sudah memiliki pengumpulan. Ubah statusnya menjadi ditutup.")
        if item.meeting_id != meeting.id and item.meeting.class_id != meeting.class_id:
            raise ValidationError({"meeting_id": "Pilih pertemuan di kelas yang sama."})
    counted = item is not None and (item.component_id, item.weight) != (data["component_id"], weight)
    action = "ubah" if item else "tambah"
    if item is None:
        item = Assignment(created_by=current_user.id)
        db.session.add(item)
    for name in ("title", "description", "kind", "due_at", "allow_late", "status"):
        setattr(item, name, data[name])
    item.meeting_id, item.component_id, item.weight = meeting.id, component.id if component else None, weight
    if publishing:
        item.published_at = now()
    db.session.flush()
    db.session.refresh(item)
    audit.record("crud", f"{action}_tugas", f"Tugas {item.title} di {klass.label} pertemuan {meeting.number} disimpan")
    if publishing:
        _announce(item)
    for changed in {c.id: c for c in klass.components}.values():
        db.session.expire(changed, ["assignments"])
    # Tugas baru membuat komponennya belum lengkap, jadi nilai akhir selalu diperiksa ulang.
    if component or counted:
        grading.recalculate([klass.id], "komposisi")
        alerts.check_grades(class_ids=[klass.id])
    return item


def _collected(item):
    return db.session.scalar(db.select(Submission.id).where(Submission.assignment_id == item.id).limit(1))


def delete(item):
    if _collected(item):
        raise Conflict("Tugas ini sudah memiliki pengumpulan atau nilai. Ubah statusnya menjadi ditutup.")
    klass, component = item.meeting.klass, item.component
    audit.record("crud", "hapus_tugas", f"Tugas {item.title} di {klass.label} dihapus")
    db.session.delete(item)
    db.session.flush()
    if component:
        db.session.expire(component, ["assignments"])
        grading.recalculate([klass.id], "komposisi")


def _announce(item):
    klass = item.meeting.klass
    members = db.session.scalars(db.select(Student).join(Enrollment).where(Enrollment.class_id == klass.id, Student.user_id.isnot(None))
                                 .options(db.joinedload(Student.user)))
    for student in members:
        notifications.in_app(student.user, f"Tugas baru: {item.title}", f"{klass.label}, pertemuan {item.meeting.number}. "
                             f"Kumpulkan sebelum {item.due_at:{DUE_FORMAT}}.", link=f"/tugas/{item.id}", category="tugas", source=klass.label)


def is_late(item, moment):
    return bool(moment and moment > item.due_at)


def submit(item, enrollment, answer, link, upload):
    """Simpan atau ganti pengumpulan. Pengumpulan terkunci setelah dinilai."""
    if item.status != "aktif":
        raise Conflict("Tugas ini tidak menerima pengumpulan.")
    moment = now()
    if is_late(item, moment) and not item.allow_late:
        raise Conflict("Batas waktu sudah lewat dan tugas ini tidak menerima pengumpulan terlambat.")
    if link and (urlsplit(link).scheme not in ("http", "https") or not urlsplit(link).netloc):
        raise ValidationError({"link": "Tautan harus diawali http:// atau https://."})
    row = db.session.scalar(db.select(Submission).where(Submission.assignment_id == item.id, Submission.enrollment_id == enrollment.id).with_for_update())
    if row and row.score is not None:
        raise Conflict("Tugas ini sudah dinilai sehingga tidak bisa diubah.")
    has_file = upload is not None and upload.filename
    if not (answer or link or has_file or (row and row.file_path)):
        raise ValidationError({"answer": "Isi jawaban, tautan, atau lampirkan berkas."})
    if row is None:
        row = Submission(assignment_id=item.id, enrollment_id=enrollment.id)
        db.session.add(row)
    replaced = None
    if has_file:
        replaced = row.file_path
        row.file_path, row.file_name = storage.save_submission(item.id, upload)
    row.answer, row.link, row.submitted_at = answer, link, moment
    db.session.flush()
    audit.record("crud", "kumpul_tugas", f"{enrollment.student.name} mengumpulkan {item.title}")
    storage.discard("pengumpulan", replaced)
    return row


def grade(item, items):
    """items: [{enrollment_id, score, feedback}]. Peserta tanpa pengumpulan tetap bisa dinilai."""
    klass = item.meeting.klass
    members = {e.id: e for e in db.session.scalars(db.select(Enrollment).where(Enrollment.class_id == klass.id).options(db.joinedload(Enrollment.student)))}
    existing = {row.enrollment_id: row for row in item.submissions}
    changed = 0
    for entry in items:
        enrollment = members.get(entry["enrollment_id"])
        if enrollment is None:
            raise ValidationError({"items": f"Peserta {entry['enrollment_id']} bukan anggota kelas ini."})
        row = existing.get(enrollment.id)
        if row is None:
            if entry["score"] is None and not entry["feedback"]:
                continue
            row = existing[enrollment.id] = Submission(assignment_id=item.id, enrollment_id=enrollment.id)
            db.session.add(row)
        new_score = grading.remember(enrollment.id, f"Tugas: {item.title}", row.score, entry["score"], "tugas")
        if not new_score and row.feedback == entry["feedback"]:
            continue
        row.score, row.feedback = entry["score"], entry["feedback"]
        row.graded_by, row.graded_at = (current_user.id, now()) if entry["score"] is not None else (None, None)
        changed += 1
        if new_score and entry["score"] is not None and enrollment.student.user:
            notifications.in_app(enrollment.student.user, f"Nilai tugas {item.title}: {_points(entry['score'])}",
                                 f"{klass.label}. {entry['feedback'] or 'Buka tugas untuk melihat rinciannya.'}"[:1000],
                                 link=f"/tugas/{item.id}", category="nilai", source=klass.label)
    db.session.flush()
    if item.component_id:
        grading.recalculate([klass.id], "tugas", [entry["enrollment_id"] for entry in items])
        alerts.check_grades(class_ids=[klass.id])
    audit.record("crud", "nilai_tugas", f"{changed} penilaian {item.title} di {klass.label} disimpan")
    return changed


def remind(hours=24):
    """Ingatkan mahasiswa yang belum mengumpulkan. dedup_key mencegah pengingat ganda."""
    moment, sent = now(), 0
    items = db.session.scalars(db.select(Assignment).join(Meeting).join(Class).join(Semester).where(
        Assignment.status == "aktif", Semester.is_active.is_(True), Assignment.due_at > moment, Assignment.due_at <= moment + timedelta(hours=hours)))
    for item in items.all():
        done = db.select(Submission.enrollment_id).where(Submission.assignment_id == item.id, Submission.submitted_at.isnot(None))
        for student in db.session.scalars(db.select(Student).join(Enrollment).where(
                Enrollment.class_id == item.meeting.class_id, Student.user_id.isnot(None), Enrollment.id.not_in(done))):
            sent += notifications.in_app(student.user, f"Belum dikumpulkan: {item.title}", f"{item.meeting.klass.label}. Batas waktu {item.due_at:{DUE_FORMAT}}.",
                                         "warning", f"/tugas/{item.id}", category="tugas", source=item.meeting.klass.label,
                                         dedup_key=f"tugas:{item.id}:{student.user_id}:{item.due_at:%Y%m%d%H%M}")
    return sent
