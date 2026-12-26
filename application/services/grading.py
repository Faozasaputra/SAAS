"""Komposisi nilai per kelas dan perhitungan nilai akhir.

Nilai akhir = jumlah (nilai komponen x bobot komponen). Aturan yang dijaga di sini:
- Total bobot komponen satu kelas selalu 100%.
- Komponen yang memiliki tugas dihitung dari tugasnya dan tidak bisa diisi manual, jadi tidak ada nilai yang terhitung dua kali.
- Nilai yang belum ada membuat nilai akhir kosong. Sistem tidak pernah menganggapnya nol.
"""
from decimal import ROUND_HALF_UP, Decimal

from flask import has_request_context
from flask_login import current_user

from ..extensions import db
from ..models import Class, ComponentScore, Enrollment, Grade, GradeComponent, GradeHistory, Semester, Submission
from ..utils.errors import Conflict, ValidationError
from . import audit, settings

CENT = Decimal("0.01")
DEFAULTS = (("Tugas", "tugas", "grade.weight_assignment"), ("UTS", "uts", "grade.weight_midterm"), ("UAS", "uas", "grade.weight_final"))


def _round(value):
    return value.quantize(CENT, rounding=ROUND_HALF_UP)


def final_score(parts):
    """parts: daftar (nilai, bobot persen). None bila daftar kosong atau ada nilai yang belum tersedia."""
    parts = list(parts)
    if not parts or any(score is None for score, _ in parts):
        return None
    return _round(sum(Decimal(str(score)) * Decimal(str(weight)) for score, weight in parts) / 100)


def classify(score, scales):
    """(huruf, lulus) berdasarkan kategori yang diurutkan dari nilai minimal tertinggi."""
    if score is None:
        return None, None
    for scale in scales:
        if score >= scale.min_score:
            return scale.letter, scale.is_passing
    return None, None


def add_default_components(klass):
    """Kelas baru memakai komposisi bawaan dari Pengaturan. Dosen bisa mengubahnya kemudian."""
    for position, (name, kind, key) in enumerate(DEFAULTS, start=1):
        if settings.get(key) > 0:
            klass.components.append(GradeComponent(name=name, kind=kind, weight=settings.get(key), position=position))


def _user_id():
    return current_user.id if has_request_context() and current_user.is_authenticated else None


def remember(enrollment_id, item, old, new, source):
    """Catat perubahan nilai. Nilai yang sama tidak dicatat."""
    if old == new:
        return False
    db.session.add(GradeHistory(enrollment_id=enrollment_id, item=item[:170], old_score=old, new_score=new, source=source, changed_by=_user_id()))
    return True


def breakdown(klass_ids):
    """{enrollment_id: {component_id: (nilai, bobot yang sudah dinilai, kontribusi)}} untuk beberapa kelas.

    kontribusi adalah nilai x bobot tanpa pembulatan, hanya terisi bila komponen lengkap.
    """
    components = db.session.scalars(db.select(GradeComponent).where(GradeComponent.class_id.in_(klass_ids))
                                    .options(db.selectinload(GradeComponent.assignments)).order_by(GradeComponent.position, GradeComponent.id)).all()
    manual = [component.id for component in components if not component.assignments]
    result = {}
    for score in db.session.scalars(db.select(ComponentScore).where(ComponentScore.component_id.in_(manual))):
        weight = next(c.weight for c in components if c.id == score.component_id)
        result.setdefault(score.enrollment_id, {})[score.component_id] = (score.score, weight, score.score * weight)
    marks = {}
    assignments = [assignment.id for component in components for assignment in component.assignments]
    for assignment_id, enrollment_id, score in db.session.execute(db.select(Submission.assignment_id, Submission.enrollment_id, Submission.score)
                                                                  .where(Submission.assignment_id.in_(assignments), Submission.score.isnot(None))):
        marks.setdefault(enrollment_id, {})[assignment_id] = score
    for component in components:
        planned = sum(assignment.weight for assignment in component.assignments)
        for enrollment_id, scores in marks.items():
            graded = [(scores[a.id], a.weight) for a in component.assignments if a.id in scores]
            if not graded:
                continue
            complete = len(graded) == len(component.assignments) and planned == component.weight
            total = sum(score * weight for score, weight in graded) if complete else None
            result.setdefault(enrollment_id, {})[component.id] = (
                _round(total / component.weight) if complete else None, sum(weight for _, weight in graded), total)
    return components, result


def recalculate(class_ids, source, enrollment_ids=None):
    """Hitung ulang nilai akhir. Mengembalikan jumlah nilai akhir yang berubah."""
    class_ids = list(class_ids)
    # Kunci kelas agar dua penyimpanan yang bersamaan tidak saling menimpa hasil hitungan.
    db.session.execute(db.select(Class.id).where(Class.id.in_(class_ids)).with_for_update()).all()
    db.session.flush()
    components, scores = breakdown(class_ids)
    by_class = {}
    for component in components:
        by_class.setdefault(component.class_id, []).append(component)
    query = db.select(Enrollment).where(Enrollment.class_id.in_(class_ids)).options(db.joinedload(Enrollment.grade))
    if enrollment_ids is not None:
        query = query.where(Enrollment.id.in_(enrollment_ids))
    scales, changed = settings.scales(), 0
    for enrollment in db.session.scalars(query):
        own, parts = scores.get(enrollment.id, {}), by_class.get(enrollment.class_id, [])
        contributions = [own.get(component.id, (None, 0, None))[2] for component in parts]
        final = None if not parts or None in contributions else _round(sum(contributions) / 100)
        grade = enrollment.grade
        if grade is None:
            if final is None:
                continue
            grade = enrollment.grade = Grade()
        if remember(enrollment.id, "Nilai akhir", grade.final_score, final, source):
            changed += 1
            grade.updated_by = _user_id() or grade.updated_by
        grade.final_score = final
        grade.letter, grade.is_passed = classify(final, scales)
    db.session.flush()
    return changed


def recalculate_active():
    """Kategori huruf berubah: terapkan pada semester aktif. Nilai semester yang sudah ditutup tetap."""
    grades = db.session.scalars(db.select(Grade).join(Enrollment).join(Class).join(Semester).where(Semester.is_active.is_(True))).all()
    scales = settings.scales()
    for grade in grades:
        grade.letter, grade.is_passed = classify(grade.final_score, scales)
    db.session.flush()
    return len(grades)


def save_scores(klass, items, source="manual"):
    """items: [{enrollment_id, scores: [{component_id, score}]}]. score None menghapus nilai komponen."""
    members = set(db.session.scalars(db.select(Enrollment.id).where(Enrollment.class_id == klass.id)))
    components = {component.id: component for component in klass.components}
    existing = {(row.enrollment_id, row.component_id): row for row in db.session.scalars(
        db.select(ComponentScore).where(ComponentScore.component_id.in_(components)))}
    changed = 0
    for item in items:
        if item["enrollment_id"] not in members:
            raise ValidationError({"items": f"Peserta {item['enrollment_id']} bukan anggota kelas ini."})
        for entry in item["scores"]:
            component = components.get(entry["component_id"])
            if component is None:
                raise ValidationError({"items": "Komponen penilaian tidak ditemukan di kelas ini."})
            if component.assignments:
                raise Conflict(f"Nilai {component.name} dihitung dari tugas. Ubah nilainya di halaman Tugas.")
            key = (item["enrollment_id"], component.id)
            row = existing.get(key)
            if not remember(key[0], component.name, row.score if row else None, entry["score"], source):
                continue
            changed += 1
            if entry["score"] is None:
                db.session.delete(existing.pop(key))
            elif row is None:
                existing[key] = ComponentScore(component_id=component.id, enrollment_id=key[0], score=entry["score"], updated_by=_user_id())
                db.session.add(existing[key])
            else:
                row.score, row.updated_by = entry["score"], _user_id()
    recalculate([klass.id], source, [item["enrollment_id"] for item in items])
    audit.record("crud", "simpan_nilai", f"{changed} nilai {klass.label} disimpan")
    return changed


def save_components(klass, items):
    """Ganti komposisi nilai satu kelas, lalu hitung ulang nilai akhirnya."""
    names = [item["name"].lower() for item in items]
    if len(set(names)) != len(names):
        raise ValidationError({"items": "Nama komponen tidak boleh sama."})
    total = sum(item["weight"] for item in items)
    if total != 100:
        raise ValidationError({"items": f"Total bobot harus 100%. Saat ini {total.normalize():f}%."})
    known = {component.id: component for component in klass.components}
    kept = {item["id"] for item in items if item["id"]}
    if kept - set(known):
        raise ValidationError({"items": "Komponen penilaian tidak ditemukan di kelas ini."})
    for component in list(klass.components):
        used = component.assignments or db.session.scalar(db.select(ComponentScore.id).where(ComponentScore.component_id == component.id).limit(1))
        if component.id not in kept:
            if used:
                raise Conflict(f"{component.name} sudah memiliki nilai atau tugas sehingga tidak bisa dihapus.")
            klass.components.remove(component)
    # Nama dilepas dulu agar dua komponen bisa bertukar nama tanpa melanggar batasan unik.
    for component in klass.components:
        component.name = f"~{component.id}"
    db.session.flush()
    for position, item in enumerate(items, start=1):
        component = known.get(item["id"])
        if component is None:
            component = GradeComponent()
            klass.components.append(component)
        planned = sum(assignment.weight for assignment in component.assignments)
        if planned > item["weight"]:
            raise ValidationError({"items": f"Bobot {item['name']} tidak boleh di bawah total bobot tugasnya ({planned.normalize():f}%)."})
        component.name, component.kind, component.weight, component.position = item["name"], item["kind"], item["weight"], position
    db.session.flush()
    db.session.refresh(klass, ["components"])
    changed = recalculate([klass.id], "komposisi")
    text = ", ".join(f"{component.name} {component.weight.normalize():f}%" for component in klass.components)
    audit.record("crud", "ubah_komposisi", f"Komposisi nilai {klass.label}: {text}")
    return changed


def rows(enrollments):
    """Nilai siap tampil untuk daftar peserta, beserta komponen yang belum lengkap."""
    enrollments = list(enrollments)
    components, scores = breakdown({enrollment.class_id for enrollment in enrollments})
    by_class = {}
    for component in components:
        by_class.setdefault(component.class_id, []).append(component)
    result = []
    for enrollment in enrollments:
        own = scores.get(enrollment.id, {})
        parts = by_class.get(enrollment.class_id, [])
        result.append((enrollment, {
            "scores": {component.id: own.get(component.id, (None, 0, None))[0] for component in parts},
            "assessed": sum((own.get(component.id, (None, 0, None))[1] for component in parts), Decimal(0)),
            "missing": [component.name for component in parts if own.get(component.id, (None, 0, None))[0] is None],
        }))
    return by_class, result
