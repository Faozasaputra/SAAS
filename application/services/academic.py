"""Aturan bisnis untuk data master akademik."""
from sqlalchemy import func

from ..extensions import db
from ..models import (Alert, Assignment, Attendance, Class, ComponentScore, Course, Enrollment, Grade, GradeHistory, Lecturer, Meeting,
                      Semester, Student, Submission)
from ..permissions import LECTURER, STUDENT
from ..utils.clock import today
from ..utils.errors import Conflict, ValidationError
from . import accounts, audit, grading


def _count(model, *conditions):
    return db.session.scalar(db.select(func.count()).select_from(model).where(*conditions))


def _unique(model, item, data, names):
    errors = {}
    for name in names:
        value = data.get(name)
        if value is None:
            continue
        query = db.select(model.id).where(getattr(model, name) == value)
        if item is not None and item.id:
            query = query.where(model.id != item.id)
        if db.session.scalar(query):
            errors[name] = "Sudah dipakai data lain."
    if errors:
        raise ValidationError(errors)


def _save(model, item, data, label):
    action = "ubah" if item else "tambah"
    if item is None:
        item = model()
        db.session.add(item)
    for name, value in data.items():
        setattr(item, name, value)
    db.session.flush()
    audit.record("crud", f"{action}_{label.split()[0]}", f"{label} disimpan")
    return item


def _delete(item, label):
    db.session.delete(item)
    db.session.flush()
    audit.record("crud", f"hapus_{label.split()[0]}", f"{label} dihapus")


def save_student(data, item=None):
    _unique(Student, item, data, ("nim", "email"))
    return _save(Student, item, data, f"mahasiswa {data['nim']} {data['name']}")


def delete_student(item):
    if _count(Enrollment, Enrollment.student_id == item.id):
        raise Conflict("Mahasiswa ini terdaftar di kelas. Ubah statusnya menjadi nonaktif agar riwayat tetap utuh.")
    user = item.user
    _delete(item, f"mahasiswa {item.nim} {item.name}")
    if user:
        db.session.delete(user)


def save_lecturer(data, item=None):
    _unique(Lecturer, item, data, ("nidn", "email"))
    return _save(Lecturer, item, data, f"dosen {data['nidn']} {data['name']}")


def delete_lecturer(item):
    if _count(Class, Class.lecturer_id == item.id):
        raise Conflict("Dosen ini mengampu kelas. Ubah statusnya menjadi nonaktif agar riwayat tetap utuh.")
    user = item.user
    _delete(item, f"dosen {item.nidn} {item.name}")
    if user:
        db.session.delete(user)


def create_account(person):
    if person.user:
        raise Conflict("Data ini sudah memiliki akun.")
    is_student = isinstance(person, Student)
    username = person.nim if is_student else person.nidn
    user, password = accounts.create(username, person.name, STUDENT if is_student else LECTURER, person.email)
    person.user = user
    db.session.flush()
    return user, password


def save_course(data, item=None):
    _unique(Course, item, data, ("code",))
    return _save(Course, item, data, f"mata_kuliah {data['code']} {data['name']}")


def delete_course(item):
    if _count(Class, Class.course_id == item.id):
        raise Conflict("Mata kuliah ini memiliki kelas. Nonaktifkan mata kuliah agar riwayat tetap utuh.")
    _delete(item, f"mata_kuliah {item.code} {item.name}")


def save_semester(data, item=None):
    _unique(Semester, item, data, ("code",))
    if data["end_date"] <= data["start_date"]:
        raise ValidationError({"end_date": "Tanggal selesai harus setelah tanggal mulai."})
    if data["is_active"]:
        db.session.execute(db.update(Semester).values(is_active=False))
    elif item is not None and item.is_active:
        raise Conflict("Aktifkan semester lain terlebih dahulu. Sistem memerlukan satu semester aktif.")
    return _save(Semester, item, data, f"semester {data['code']}")


def delete_semester(item):
    if item.is_active or _count(Class, Class.semester_id == item.id):
        raise Conflict("Semester aktif atau semester yang memiliki kelas tidak bisa dihapus.")
    _delete(item, f"semester {item.code}")


def save_class(data, item=None):
    errors = {}
    course = db.session.get(Course, data["course_id"])
    lecturer = db.session.get(Lecturer, data["lecturer_id"])
    if course is None or (not course.is_active and (item is None or item.course_id != course.id)):
        errors["course_id"] = "Pilih mata kuliah yang aktif."
    if lecturer is None or (lecturer.status != "aktif" and (item is None or item.lecturer_id != lecturer.id)):
        errors["lecturer_id"] = "Pilih dosen yang aktif."
    if db.session.get(Semester, data["semester_id"]) is None:
        errors["semester_id"] = "Semester tidak ditemukan."
    if errors:
        raise ValidationError(errors)
    query = db.select(Class.id).where(Class.course_id == data["course_id"], Class.semester_id == data["semester_id"],
                                      Class.code == data["code"])
    if item is not None:
        query = query.where(Class.id != item.id)
        members = _count(Enrollment, Enrollment.class_id == item.id)
        if data["capacity"] < members:
            raise ValidationError({"capacity": f"Kapasitas tidak boleh di bawah jumlah peserta saat ini ({members})."})
        if members and (item.course_id, item.semester_id) != (data["course_id"], data["semester_id"]):
            raise Conflict("Mata kuliah dan semester tidak bisa diubah setelah kelas memiliki peserta.")
    if db.session.scalar(query):
        raise ValidationError({"code": "Kode kelas ini sudah ada untuk mata kuliah dan semester tersebut."})
    is_new = item is None
    item = _save(Class, item, data, f"kelas {course.code} {data['code']}")
    if is_new:
        grading.add_default_components(item)
        db.session.flush()
    return item


def delete_class(item):
    if _count(Enrollment, Enrollment.class_id == item.id) or _count(Meeting, Meeting.class_id == item.id):
        raise Conflict("Kelas masih memiliki peserta atau pertemuan. Hapus keduanya terlebih dahulu.")
    _delete(item, f"kelas {item.label}")


def enroll(klass, student_ids):
    """Daftarkan beberapa mahasiswa sekaligus. Semua berhasil atau semua batal."""
    # Kunci baris kelas agar kapasitas tetap benar saat dua pendaftaran berjalan bersamaan.
    db.session.execute(db.select(Class.id).where(Class.id == klass.id).with_for_update())
    ids = list(dict.fromkeys(student_ids))
    students = db.session.scalars(db.select(Student).where(Student.id.in_(ids))).all()
    if len(students) != len(ids):
        raise ValidationError({"items": "Ada mahasiswa yang tidak ditemukan."})
    if _count(Enrollment, Enrollment.class_id == klass.id) + len(ids) > klass.capacity:
        raise Conflict(f"Kapasitas kelas {klass.capacity} orang tidak mencukupi.")
    inactive = [student.name for student in students if student.status != "aktif"]
    if inactive:
        raise ValidationError({"items": "Status tidak aktif: " + ", ".join(inactive)})
    taken = db.session.scalars(
        db.select(Student.name).join(Enrollment).join(Class).where(
            Student.id.in_(ids), Class.course_id == klass.course_id, Class.semester_id == klass.semester_id)).all()
    if taken:
        raise Conflict("Sudah terdaftar pada mata kuliah ini di semester yang sama: " + ", ".join(sorted(set(taken))))
    db.session.add_all(Enrollment(class_id=klass.id, student_id=student.id) for student in students)
    db.session.flush()
    audit.record("crud", "daftar_kelas", f"{len(students)} mahasiswa didaftarkan ke {klass.label}")
    return len(students)


def unenroll(enrollment):
    if any(_count(model, model.enrollment_id == enrollment.id) for model in (Grade, ComponentScore, GradeHistory, Submission, Attendance)):
        raise Conflict("Peserta ini sudah memiliki nilai, tugas, atau presensi sehingga tidak bisa dikeluarkan.")
    # Peserta tanpa presensi pun bisa punya alert kehadiran. Riwayatnya ikut dihapus.
    db.session.execute(db.delete(Alert).where(Alert.rule.in_(("kehadiran", "nilai")), Alert.class_id == enrollment.class_id,
                                              Alert.student_id == enrollment.student_id))
    audit.record("crud", "keluar_kelas", f"{enrollment.student.name} dikeluarkan dari {enrollment.klass.label}")
    db.session.delete(enrollment)


def save_meeting(klass, data, item=None):
    query = db.select(Meeting.id).where(Meeting.class_id == klass.id, Meeting.number == data["number"])
    if item is not None:
        query = query.where(Meeting.id != item.id)
    if db.session.scalar(query):
        raise ValidationError({"number": "Nomor pertemuan ini sudah ada."})
    semester = klass.semester
    if not semester.start_date <= data["date"] <= semester.end_date:
        raise ValidationError({"date": f"Tanggal harus dalam semester {semester.name} "
                                       f"({semester.start_date:%d-%m-%Y} sampai {semester.end_date:%d-%m-%Y})."})
    recorded = item is not None and _count(Attendance, Attendance.meeting_id == item.id)
    if data["status"] == "berlangsung" and not recorded:
        raise ValidationError({"status": "Status ini terisi otomatis saat presensi disimpan."})
    if data["status"] == "terjadwal" and recorded:
        raise Conflict("Pertemuan ini sudah memiliki presensi.")
    if recorded and data["date"] > today():
        raise ValidationError({"date": "Pertemuan yang sudah memiliki presensi tidak bisa dipindah ke tanggal mendatang."})
    return _save(Meeting, item, {**data, "class_id": klass.id}, f"pertemuan {klass.label} ke-{data['number']}")


def delete_meeting(item):
    if _count(Attendance, Attendance.meeting_id == item.id):
        raise Conflict("Pertemuan ini sudah memiliki presensi. Ubah statusnya menjadi batal.")
    if _count(Assignment, Assignment.meeting_id == item.id):
        raise Conflict("Pertemuan ini memiliki tugas. Hapus atau pindahkan tugasnya lebih dulu.")
    _delete(item, f"pertemuan {item.klass.label} ke-{item.number}")
