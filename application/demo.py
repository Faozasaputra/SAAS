"""Data contoh untuk presentasi dan uji coba. Semua nama dan alamat email fiktif."""
import random
from datetime import datetime, time, timedelta

from .commands import init_data
from .extensions import db
from .models import (Assignment, Attendance, Class, ComponentScore, Course, Enrollment, GradeComponent, Lecturer, Meeting, Semester, Student,
                     Submission, User)
from .services import alerts, audit, grading, settings
from .utils.clock import now, today

FIRST = ("Adi", "Bagas", "Citra", "Dewi", "Eka", "Fajar", "Gita", "Hana", "Indra", "Joko", "Kartika", "Laras",
         "Mega", "Nanda", "Oki", "Putri", "Raka", "Sari", "Tegar", "Umi", "Vina", "Wahyu", "Yoga", "Zahra")
LAST = ("Pratama", "Wibowo", "Lestari", "Saputra", "Nugroho", "Rahayu", "Hidayat", "Permata", "Santoso", "Utami", "Kurnia", "Setiawan")
LECTURERS = ("Ahmad Subekti", "Ratna Wulandari", "Bambang Hartono", "Siti Maryam", "Dimas Prakoso")
COURSES = (("INF301", "Pemrograman Web", 3), ("INF302", "Basis Data Lanjut", 3), ("INF303", "IT Automation", 3),
           ("INF304", "Jaringan Komputer", 3), ("INF305", "Statistika", 2), ("INF306", "Rekayasa Perangkat Lunak", 3))
# (indeks mata kuliah, kode, indeks dosen, jadwal, ruang, tingkat kehadiran)
CLASSES = ((0, "A", 0, "Senin 08.00", "Lab 1", .95), (0, "B", 0, "Selasa 10.00", "Lab 2", .91), (1, "A", 1, "Rabu 08.00", "R 201", .93),
           (2, "A", 2, "Kamis 13.00", "Lab 3", .97), (3, "A", 3, "Jumat 09.00", "R 105", .78), (4, "A", 4, "Senin 13.00", "R 203", .90),
           (5, "A", 1, "Rabu 13.00", "R 204", .94))
MEETINGS = 14
TOPICS = ("Pengantar dan kontrak kuliah", "Konsep dasar", "Studi kasus pertama", "Praktik terbimbing", "Analisis kebutuhan", "Perancangan", "Implementasi awal",
          "Ujian tengah semester", "Pendalaman materi", "Integrasi", "Pengujian", "Presentasi kemajuan", "Penyempurnaan", "Ujian akhir semester")
# Komposisi khusus per indeks kelas. Kelas lain memakai komposisi bawaan 20/40/40.
COMPOSITIONS = {0: (("Tugas", "tugas", 40), ("UTS", "uts", 25), ("UAS", "uas", 35)),
                3: (("Praktikum", "tugas", 30), ("Proyek", "lainnya", 20), ("UTS", "uts", 20), ("UAS", "uas", 30))}
# indeks kelas: (pertemuan, judul, jenis, komponen, bobot, status pengisian)
ASSIGNMENTS = {0: ((2, "Halaman profil dengan HTML dan CSS", "praktikum", "Tugas", 10, "dinilai"), (5, "Formulir pendaftaran dengan validasi", "tugas", "Tugas", 15, "dinilai"),
                   (10, "Aplikasi CRUD sederhana", "proyek", "Tugas", 15, "menunggu"), (11, "Latihan debugging", "kuis", None, 0, "terbuka")),
               3: ((3, "Skrip backup terjadwal", "praktikum", "Praktikum", 15, "dinilai"), (9, "Monitoring layanan", "praktikum", "Praktikum", 15, "terbuka")),
               2: ((10, "Normalisasi basis data perpustakaan", "tugas", None, 0, "terbuka"),),
               6: ((9, "Dokumen kebutuhan sistem", "tugas", None, 0, "terbuka"),)}


def seed(password):
    if db.session.scalar(db.select(User.id).where(User.username == "admin.demo")):
        return None
    init_data()
    rng = random.Random(7)
    settings.update({"app.institution": "Kampus Contoh"})

    admin = User(username="admin.demo", full_name="Admin Contoh", email="admin.demo@example.com", role="admin")
    admin.set_password(password)
    lecturers = [Lecturer(nidn=f"05100188{i + 1:02d}", name=name, email=f"dosen{i + 1}@example.com", phone=f"0812000000{i + 1:02d}",
                          program="Informatika") for i, name in enumerate(LECTURERS)]
    names = rng.sample([f"{first} {last}" for first in FIRST for last in LAST], 44)
    students = [Student(nim=f"24010{i + 1:03d}" if i < 30 else f"25010{i + 1:03d}", name=name, email=f"mahasiswa{i + 1}@example.com",
                        program="Informatika" if i % 4 else "Sistem Informasi", entry_year=2024 if i < 30 else 2025)
                for i, name in enumerate(names)]
    students[42].status, students[43].status = "cuti", "lulus"
    for person, role, username in [(item, "dosen", item.nidn) for item in lecturers] + [(item, "mahasiswa", item.nim) for item in students]:
        person.user = User(username=username, full_name=person.name, email=person.email, role=role)
        person.user.set_password(password)
    courses = [Course(code=code, name=name, credits=credits) for code, name, credits in COURSES]

    start = today() - timedelta(days=75)
    past = Semester(code="CONTOH-1", name="Semester Contoh 1", start_date=start - timedelta(days=180), end_date=start - timedelta(days=30))
    active = Semester(code="CONTOH-2", name="Semester Contoh 2", start_date=start, end_date=start + timedelta(days=140), is_active=True)
    db.session.add_all([admin, *lecturers, *students, *courses, past, active])
    db.session.flush()

    built = []
    present_rate = {student.id: rng.choice((1.05, 1.05, 1.05, 1, 1, 1, .97, .7)) for student in students}
    present_rate[students[0].id] = .8
    for number, (course, code, lecturer, schedule, room, rate) in enumerate(CLASSES):
        klass = Class(course=courses[course], semester=active, lecturer=lecturers[lecturer], code=code, schedule=schedule, room=room, capacity=30)
        db.session.add(klass)
        pool = students[:21] if code == "A" else students[21:42]
        members = [Enrollment(klass=klass, student=student) for student in pool]
        db.session.add_all(members)
        if number in COMPOSITIONS:
            klass.components = [GradeComponent(name=name, kind=kind, weight=weight, position=i) for i, (name, kind, weight) in enumerate(COMPOSITIONS[number], 1)]
        else:
            grading.add_default_components(klass)
        first = start + timedelta(days=number % 5)
        meetings = []
        for index in range(MEETINGS):
            date = first + timedelta(weeks=index)
            passed = date < today()
            held = passed and not (number in (0, 4) and date + timedelta(weeks=1) >= today())  # Dua kelas sengaja menyisakan presensi yang belum diisi.
            meeting = Meeting(klass=klass, number=index + 1, date=date, topic=TOPICS[index], status="berlangsung" if held else "terjadwal")
            meetings.append(meeting)
            db.session.add(meeting)
            if held:
                for member in members:
                    present = rng.random() < min(rate * present_rate[member.student.id], .99)
                    status = "hadir" if present else rng.choice(("alpa", "alpa", "izin", "sakit"))
                    db.session.add(Attendance(meeting=meeting, enrollment=member, status=status, arrived_at=time(8, rng.randint(0, 14)) if present else None,
                                              note={"izin": "Surat izin", "sakit": "Surat dokter"}.get(status)))
        db.session.flush()
        _scores(rng, klass, members, meetings, ASSIGNMENTS.get(number, ()), complete=number % 3 != 2)
        built.append(klass.id)
    old = Class(course=courses[4], semester=past, lecturer=lecturers[4], code="A", schedule="Selasa 08.00", room="R 101", capacity=30)
    grading.add_default_components(old)
    db.session.add(old)
    members = [Enrollment(klass=old, student=student) for student in students[:15]]
    db.session.add_all(members)
    db.session.flush()
    _scores(rng, old, members, [], (), complete=True)
    grading.recalculate([*built, old.id], "manual")
    db.session.flush()
    alerts.check_all()
    audit.record("crud", "seed_demo", "Data contoh dibuat", actor="terminal")
    db.session.commit()
    return f"{len(students)} mahasiswa, {len(lecturers)} dosen, {len(courses)} mata kuliah, {len(CLASSES) + 1} kelas"


def _scores(rng, klass, members, meetings, plans, complete):
    """Nilai contoh. Sebagian kelas sengaja belum memiliki nilai UAS."""
    base = {member.id: rng.gauss(76, 10) for member in members}
    mark = lambda member: round(min(100, max(20, base[member.id] + rng.gauss(0, 7))))
    components = {component.name: component for component in klass.components}
    for number, title, kind, component, weight, state in plans:
        meeting = meetings[number - 1]
        due = datetime.combine(today() + timedelta(days=2 + number % 4), time(23, 59)) if state == "terbuka" else datetime.combine(meeting.date + timedelta(days=7), time(23, 59))
        item = Assignment(meeting=meeting, component=components.get(component), title=title, kind=kind, weight=weight, due_at=due, allow_late=True, status="aktif",
                          published_at=min(now(), datetime.combine(meeting.date, time(9))), created_by=klass.lecturer.user_id,
                          description="Kerjakan sesuai materi pertemuan, lalu kumpulkan tautan atau berkas hasilnya.")
        db.session.add(item)
        db.session.flush()
        for index, member in enumerate(members):
            if state == "terbuka" and (index == 0 or rng.random() > .3):
                continue
            submitted = due - timedelta(hours=rng.randint(-6 if state != "terbuka" else 1, 70))
            row = Submission(assignment=item, enrollment=member, answer="Hasil pengerjaan tersedia pada tautan.", link="https://example.com/tugas",
                             submitted_at=min(submitted, now()))
            if state == "dinilai":
                row.score, row.feedback, row.graded_at, row.graded_by = mark(member), rng.choice(("Sudah sesuai.", "Rapikan penamaan.", "Tambahkan penjelasan.")), now(), klass.lecturer.user_id
            db.session.add(row)
    planned = {name for _, _, _, name, _, _ in plans}
    for component in klass.components:
        if component.name in planned or (component.kind == "uas" and not complete):
            continue
        db.session.add_all(ComponentScore(component=component, enrollment=member, score=mark(member), updated_by=klass.lecturer.user_id) for member in members)
    db.session.flush()
