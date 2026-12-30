"""Isi laporan. Penulisan berkas ada di exporting.py. Persentase dan rata-rata dibulatkan hanya di sini."""
from openpyxl.utils import get_column_letter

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


def _grade_row_formulas(class_components, col_by_name, scales, row_num, final_let):
    """Membangun objek Formula Excel aktif per baris mahasiswa (Nilai akhir, Huruf, Status)
    dengan nilai display untuk PDF.
    """
    active_parts = [
        (col_by_name[comp.name], float(comp.weight))
        for comp in class_components
        if comp.name in col_by_name and float(comp.weight) > 0
    ]
    if not active_parts:
        return None, None, None

    cell_refs = [f"{get_column_letter(col_idx)}{row_num}" for col_idx, _ in active_parts]
    weighted_expr = "+".join(
        f"{get_column_letter(col_idx)}{row_num}*{weight:g}" for col_idx, weight in active_parts
    )
    total_w = sum(w for _, w in active_parts) or 100.0
    count_args = ",".join(cell_refs)
    final_expr = f'=IF(COUNT({count_args})={len(active_parts)}, ROUND(({weighted_expr})/{total_w:g}, 2), "")'

    ordered_scales = sorted(scales, key=lambda s: float(s.min_score), reverse=True)
    if ordered_scales:
        letter_chain = '""'
        for sc in reversed(ordered_scales):
            safe_let = str(sc.letter).replace('"', '""')
            letter_chain = f'IF({final_let}{row_num}>={float(sc.min_score):g}, "{safe_let}", {letter_chain})'
        letter_expr = f'=IF({final_let}{row_num}="", "", {letter_chain})'

        passing_mins = [float(s.min_score) for s in ordered_scales if s.is_passing]
        pass_min = min(passing_mins) if passing_mins else 56.0
        status_expr = (
            f'=IF({final_let}{row_num}="", "Belum lengkap", IF({final_let}{row_num}>={pass_min:g}, "Lulus", "Gagal"))'
        )
    else:
        letter_expr = None
        status_expr = None

    return final_expr, letter_expr, status_expr


def grade_table(classes):
    """Tabel nilai dan ringkasannya dengan rumus Excel otomatis di setiap baris & ringkasan kelas."""
    members = db.session.scalars(
        db.select(Enrollment).join(Student).where(Enrollment.class_id.in_([c.id for c in classes]))
        .options(db.joinedload(Enrollment.grade), db.joinedload(Enrollment.student), db.joinedload(Enrollment.klass))
        .order_by(Enrollment.class_id, Student.nim)).all()
    by_class, details = grading.rows(members)
    names = list(dict.fromkeys(component.name for klass in classes for component in by_class.get(klass.id, [])))
    scales = settings.scales()

    # Kolom Excel 1-indexed: A=Kelas(1), B=NIM(2), C=Nama(3), komponen mulai kolom 4
    col_by_name = {name: 4 + idx for idx, name in enumerate(names)}
    final_col_idx = 4 + len(names)
    final_let = get_column_letter(final_col_idx)
    status_let = get_column_letter(final_col_idx + 2)

    rows, summary = [], []
    for offset, (member, detail) in enumerate(details):
        excel_row = 5 + offset
        class_comps = by_class.get(member.class_id, [])
        own = {component.name: detail["scores"][component.id] for component in class_comps}
        grade = member.grade

        final_val = _number(getattr(grade, "final_score", None))
        letter_val = getattr(grade, "letter", None)
        status_val = pass_text(grade)

        final_expr, letter_expr, status_expr = _grade_row_formulas(
            class_comps, col_by_name, scales, excel_row, final_let
        )

        final_cell = (
            exporting.Formula(final_expr, display=final_val, num_format="0.00")
            if final_expr
            else final_val
        )
        letter_cell = (
            exporting.Formula(letter_expr, display=letter_val)
            if letter_expr
            else letter_val
        )
        status_cell = (
            exporting.Formula(status_expr, display=status_val)
            if status_expr
            else status_val
        )

        rows.append([
            member.klass.label,
            member.student.nim,
            member.student.name,
            *(_number(own.get(name)) for name in names),
            final_cell,
            letter_cell,
            status_cell,
        ])

    data_end_row = max(4 + len(rows), 5)
    for s_offset, klass in enumerate(classes):
        s_row = 5 + s_offset
        own = [member.grade for member in members if member.class_id == klass.id]
        done = [grade for grade in own if grade and grade.final_score is not None]
        avg_display = round(float(sum(g.final_score for g in done) / len(done)), 2) if done else None
        pass_display = sum(1 for g in done if g.is_passed)
        fail_display = sum(1 for g in done if not g.is_passed)

        if rows:
            peserta_cell = exporting.Formula(
                f"=COUNTIF(Laporan!$A$5:$A${data_end_row}, A{s_row})",
                display=len(own),
                num_format="#,##0",
            )
            lengkap_cell = exporting.Formula(
                f'=COUNTIFS(Laporan!$A$5:$A${data_end_row}, A{s_row}, Laporan!${final_let}$5:${final_let}${data_end_row}, ">=0")',
                display=len(done),
                num_format="#,##0",
            )
            avg_cell = exporting.Formula(
                f'=IFERROR(ROUND(AVERAGEIFS(Laporan!${final_let}$5:${final_let}${data_end_row}, Laporan!$A$5:$A${data_end_row}, A{s_row}, Laporan!${final_let}$5:${final_let}${data_end_row}, ">=0"), 2), "")',
                display=avg_display,
                num_format="0.00",
            )
            lulus_cell = exporting.Formula(
                f'=COUNTIFS(Laporan!$A$5:$A${data_end_row}, A{s_row}, Laporan!${status_let}$5:${status_let}${data_end_row}, "Lulus")',
                display=pass_display,
                num_format="#,##0",
            )
            gagal_cell = exporting.Formula(
                f'=COUNTIFS(Laporan!$A$5:$A${data_end_row}, A{s_row}, Laporan!${status_let}$5:${status_let}${data_end_row}, "Gagal")',
                display=fail_display,
                num_format="#,##0",
            )
        else:
            peserta_cell, lengkap_cell, avg_cell, lulus_cell, gagal_cell = (
                len(own), len(done), avg_display, pass_display, fail_display
            )

        summary.append([
            klass.label,
            ", ".join(f"{c.name} {c.weight.normalize():f}%" for c in by_class.get(klass.id, [])),
            peserta_cell,
            lengkap_cell,
            avg_cell,
            lulus_cell,
            gagal_cell,
        ])

    sections = [{"title": "Ringkasan per kelas", "rows": summary,
                 "columns": ["Kelas", "Komposisi nilai", "Peserta", "Nilai lengkap", "Rata-rata", "Lulus", "Gagal"]}]
    return {"title": "Laporan Nilai", "subtitle": f"{_class_text(classes)} Nilai akhir = jumlah nilai komponen x bobotnya.",
            "columns": ["Kelas", "NIM", "Nama", *names, "Nilai akhir", "Huruf", "Status"], "rows": rows}, sections


def attendance_table(classes):
    recap = attendance.recap(class_ids=[c.id for c in classes])
    recap.sort(key=lambda row: (row["class_label"], row["nim"]))
    names = {"critical": "Peringatan kritis", "warning": "Peringatan", None: "OK"}
    thresh = float(settings.get("attendance.threshold"))
    crit = float(settings.get("attendance.critical"))
    min_meetings = int(settings.get("attendance.min_meetings"))

    rows = []
    for offset, r in enumerate(recap):
        excel_row = 5 + offset
        pct_display = _percent(r["percent"])
        status_display = names[r["risk"]] if r["percent"] is not None else "Belum ada pertemuan"

        # Kolom: D=Pertemuan, E=Hadir, F=Izin, G=Sakit, H=Alpa, I=Kehadiran (%), J=Status
        pct_cell = exporting.Formula(
            f'=IF(D{excel_row}>0, ROUND(E{excel_row}/D{excel_row}*100, 1), "")',
            display=pct_display,
            num_format="0.0",
        )
        status_cell = exporting.Formula(
            f'=IF(D{excel_row}=0, "Belum ada pertemuan", IF(D{excel_row}<{min_meetings}, "OK", IF(E{excel_row}*100<{crit:g}*D{excel_row}, "Peringatan kritis", IF(E{excel_row}*100<{thresh:g}*D{excel_row}, "Peringatan", "OK"))))',
            display=status_display,
        )
        rows.append([
            r["class_label"], r["nim"], r["name"], r["held"], r["present"], r["izin"], r["sakit"], r["alpa"],
            pct_cell, status_cell,
        ])

    return {"title": "Laporan Presensi",
            "subtitle": f"{_class_text(classes)} Batas kehadiran {thresh:g}%.",
            "columns": ["Kelas", "NIM", "Nama", "Pertemuan", "Hadir", "Izin", "Sakit", "Alpa", "Kehadiran (%)", "Status"],
            "rows": rows}, []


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
