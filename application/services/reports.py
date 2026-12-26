"""Isi laporan. Penulisan berkas ada di exporting.py. Persentase dan rata-rata dibulatkan hanya di sini."""
from ..extensions import db
from ..models import Alert, AutomationJob, AutomationLog, Class, Course, Enrollment, Lecturer, Semester, Student
from ..repositories import scope
from ..utils.clock import now
from ..utils.errors import Forbidden
from . import attendance, audit, exporting, grading, settings

LECTURER_REPORTS = ("nilai", "presensi")
MAX_ROWS = 5000


def _stamp(value):
    return value.strftime("%d-%m-%Y %H:%M") if value else None


def _number(value):
    return None if value is None else float(value)


def students(user, params):
    rows = db.session.scalars(db.select(Student).order_by(Student.nim)).all()
    return {"title": "Laporan Mahasiswa", "subtitle": f"{len(rows)} mahasiswa.",
            "columns": ["NIM", "Nama", "Email", "Telepon", "Program Studi", "Angkatan", "Status"],
            "rows": [[s.nim, s.name, s.email, s.phone, s.program, s.entry_year, s.status] for s in rows]}


def lecturers(user, params):
    count = db.func.count(Class.id)
    query = (db.select(Lecturer, count).outerjoin(Class, db.and_(
        Class.lecturer_id == Lecturer.id, Class.semester_id.in_(db.select(Semester.id).where(Semester.is_active.is_(True)))))
        .group_by(Lecturer.id).order_by(Lecturer.name))
    rows = db.session.execute(query).all()
    return {"title": "Laporan Dosen", "subtitle": f"{len(rows)} dosen.",
            "columns": ["NIDN", "Nama", "Email", "Telepon", "Program Studi", "Status", "Kelas semester aktif"],
            "rows": [[d.nidn, d.name, d.email, d.phone, d.program, d.status, total] for d, total in rows]}


def _classes(user, params):
    query = scope.classes(user)
    if params.get("class_id"):
        return [scope.get(query, Class, params["class_id"], "Kelas tidak ditemukan.")]
    return db.session.scalars(query.join(Semester).join(Course).where(Semester.is_active.is_(True))
                              .order_by(Course.name, Class.code)).all()


def pass_text(grade):
    if grade is None or grade.is_passed is None:
        return "Belum lengkap"
    return "Lulus" if grade.is_passed else "Gagal"


def grade_table(classes):
    """Tabel nilai dan ringkasannya. Kolom komponen mengikuti komposisi setiap kelas."""
    members = db.session.scalars(
        db.select(Enrollment).join(Student).where(Enrollment.class_id.in_([c.id for c in classes]))
        .options(db.joinedload(Enrollment.grade), db.joinedload(Enrollment.student), db.joinedload(Enrollment.klass))
        .order_by(Enrollment.class_id, Student.nim)).all()
    by_class, details = grading.rows(members)
    names = list(dict.fromkeys(component.name for klass in classes for component in by_class.get(klass.id, [])))
    rows, summary = [], []
    for member, detail in details:
        own = {component.name: detail["scores"][component.id] for component in by_class.get(member.class_id, [])}
        grade = member.grade
        rows.append([member.klass.label, member.student.nim, member.student.name, *(_number(own.get(name)) for name in names),
                     _number(getattr(grade, "final_score", None)), getattr(grade, "letter", None), pass_text(grade)])
    for klass in classes:
        own = [member.grade for member in members if member.class_id == klass.id]
        done = [grade for grade in own if grade and grade.final_score is not None]
        summary.append([klass.label, ", ".join(f"{c.name} {c.weight.normalize():f}%" for c in by_class.get(klass.id, [])), len(own), len(done),
                        round(float(sum(g.final_score for g in done) / len(done)), 2) if done else None,
                        sum(1 for g in done if g.is_passed), sum(1 for g in done if not g.is_passed)])
    sections = [{"title": "Ringkasan per kelas", "rows": summary,
                 "columns": ["Kelas", "Komposisi nilai", "Peserta", "Nilai lengkap", "Rata-rata", "Lulus", "Gagal"]}]
    return {"title": "Laporan Nilai", "subtitle": f"{_class_text(classes)} Nilai akhir = jumlah nilai komponen x bobotnya.",
            "columns": ["Kelas", "NIM", "Nama", *names, "Nilai akhir", "Huruf", "Status"], "rows": rows}, sections


def attendance_table(classes):
    recap = attendance.recap(class_ids=[c.id for c in classes])
    recap.sort(key=lambda row: (row["class_label"], row["nim"]))
    names = {"critical": "Peringatan kritis", "warning": "Peringatan", None: "OK"}
    return {"title": "Laporan Presensi",
            "subtitle": f"{_class_text(classes)} Batas kehadiran {float(settings.get('attendance.threshold')):g}%.",
            "columns": ["Kelas", "NIM", "Nama", "Pertemuan", "Hadir", "Izin", "Sakit", "Alpa", "Kehadiran (%)", "Status"],
            "rows": [[r["class_label"], r["nim"], r["name"], r["held"], r["present"], r["izin"], r["sakit"], r["alpa"],
                      _percent(r["percent"]), names[r["risk"]] if r["percent"] is not None else "Belum ada pertemuan"] for r in recap]}, []


def _percent(value):
    return None if value is None else round(value, 1)


def _class_text(classes):
    if len(classes) == 1:
        return f"Kelas {classes[0].label}, {classes[0].semester.name}."
    return f"{len(classes)} kelas."


def grades(user, params):
    return grade_table(_classes(user, params))


def attendance_report(user, params):
    return attendance_table(_classes(user, params))


def attendance_sheet(meeting):
    """Daftar hadir satu pertemuan."""
    marks = {row.enrollment_id: row for row in meeting.attendance}
    members = db.session.scalars(db.select(Enrollment).join(Student).where(Enrollment.class_id == meeting.class_id)
                                 .options(db.contains_eager(Enrollment.student)).order_by(Student.nim)).all()
    rows = []
    for member in members:
        mark = marks.get(member.id)
        rows.append([member.student.nim, member.student.name, member.student.entry_year, mark.status.title() if mark else "Belum dicatat",
                     f"{mark.arrived_at:%H:%M}" if mark and mark.arrived_at else None, mark.note if mark else None])
    return {"title": f"Daftar Hadir {meeting.klass.label}",
            "subtitle": f"Pertemuan {meeting.number}, {meeting.date:%d-%m-%Y}. {meeting.topic or ''} Dosen {meeting.klass.lecturer.name}.",
            "columns": ["NIM", "Nama", "Angkatan", "Status", "Waktu", "Keterangan"], "rows": rows}


def alerts(user, params):
    rows = db.session.scalars(db.select(Alert).order_by(Alert.created_at.desc(), Alert.id.desc()).limit(MAX_ROWS)).all()
    return {"title": "Laporan Alert", "subtitle": f"{len(rows)} alert terbaru.",
            "columns": ["Dibuat", "Prioritas", "Status", "Judul", "Keterangan", "Terdeteksi", "Selesai"],
            "rows": [[_stamp(a.created_at), a.priority.title(), a.status.title(), a.title, a.message, a.occurrences,
                      _stamp(a.resolved_at)] for a in rows]}


def automation(user, params):
    rows = db.session.scalars(db.select(AutomationLog).join(AutomationJob).options(db.joinedload(AutomationLog.job))
                              .order_by(AutomationLog.id.desc()).limit(MAX_ROWS)).all()
    return {"title": "Laporan Otomatisasi", "subtitle": f"{len(rows)} eksekusi terbaru.",
            "columns": ["Mulai", "Job", "Pemicu", "Percobaan", "Status", "Durasi (ms)", "Hasil"],
            "rows": [[_stamp(r.started_at), r.job.name, r.trigger_type, r.attempt, r.status, r.duration_ms,
                      r.error or r.summary] for r in rows]}


BUILDERS = {"mahasiswa": students, "dosen": lecturers, "nilai": grades, "presensi": attendance_report,
            "alert": alerts, "otomatisasi": automation}


def write(table, file_format, sections=()):
    writer = exporting.to_pdf if file_format == "pdf" else exporting.to_xlsx
    return writer(table, settings.get("app.institution"), sections)


def export(kind, file_format, user, params):
    if user.role != "admin" and kind not in LECTURER_REPORTS:
        raise Forbidden()
    table, sections = BUILDERS[kind](user, params), ()
    if isinstance(table, tuple):
        table, sections = table
    content = write(table, file_format, sections)
    audit.record("export", f"export_{kind}", f"{table['title']} format {file_format} berisi {len(table['rows'])} baris")
    return content, f"laporan-{kind}-{now():%Y%m%d-%H%M}.{file_format}"
