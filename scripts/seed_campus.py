"""Pembuat data kampus realistis untuk Universitas Nusantara Digital (SAAS).

Struktur realistis seperti kampus:
- 2 akun Admin (`admin.kampus`, `admin.akademik`)
- 11 akun Dosen berbeda — setiap mata kuliah diampu oleh dosen yang berbeda (1 dosen = 1 mata kuliah)
- 5 Jurusan / Program Studi:
  1. Teknik Informatika (75 mhs: 3 angkatan x 25 mhs -> Kelas A, B, C)
  2. Sistem Informasi (50 mhs: lintas 3 angkatan -> Kelas A, B)
  3. Sains Data (25 mhs: lintas 3 angkatan -> Kelas A)
  4. Teknik Elektro (25 mhs: lintas 3 angkatan -> Kelas A)
  5. Manajemen (25 mhs: lintas 3 angkatan -> Kelas A)
- Total 200 Mahasiswa tersebar di 3 angkatan (2023, 2024, 2025)
- Setiap kelas berisi TEPAT 25 mahasiswa.

Jalankan:
    .\\.venv\\Scripts\\python.exe scripts\\seed_campus.py
    .\\.venv\\Scripts\\python.exe scripts\\seed_campus.py --reset
"""
from __future__ import annotations

import argparse
import os
import random
import sys
from datetime import datetime, time, timedelta
from pathlib import Path

from werkzeug.security import generate_password_hash

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from application import create_app
from application.commands import init_data
from application.extensions import db
from application.models import (
    Assignment,
    Attendance,
    Class,
    ComponentScore,
    Course,
    Enrollment,
    GradeComponent,
    Lecturer,
    Meeting,
    Semester,
    Student,
    Submission,
    User,
)
from application.services import alerts, audit, grading, settings
from application.utils.clock import now, today

ADMIN_PASSWORD = os.environ.get("CAMPUS_ADMIN_PASSWORD", "AdminKampus2026")
LECTURER_PASSWORD = os.environ.get("CAMPUS_LECTURER_PASSWORD", "DosenKampus2026")
STUDENT_PASSWORD = os.environ.get("CAMPUS_STUDENT_PASSWORD", "Mahasiswa2026")

CLASS_SIZE = 25

ADMINS = (
    ("admin.kampus", "Rizky Pratama, S.Kom.", "admin.kampus@und.ac.id"),
    ("admin.akademik", "Nadia Kusuma, M.M.", "akademik@und.ac.id"),
)

# (kode_prodi, nama_jurusan, jumlah_per_angkatan (2023, 2024, 2025))
PROGRAMS = (
    ("01", "Teknik Informatika", (25, 25, 25)),  # 75 mahasiswa -> 3 grup x 25 (Kelas A, B, C)
    ("02", "Sistem Informasi", (17, 17, 16)),    # 50 mahasiswa -> 2 grup x 25 (Kelas A, B)
    ("03", "Sains Data", (9, 8, 8)),             # 25 mahasiswa -> 1 grup x 25 (Kelas A)
    ("04", "Teknik Elektro", (8, 9, 8)),         # 25 mahasiswa -> 1 grup x 25 (Kelas A)
    ("05", "Manajemen", (8, 8, 9)),              # 25 mahasiswa -> 1 grup x 25 (Kelas A)
)

# 11 Dosen berbeda untuk 11 Mata Kuliah berbeda (1 matkul = 1 dosen unik)
# (nidn, nama_lengkap, email, telepon, jurusan)
LECTURERS_DATA = (
    ("0510018801", "Dr. Budi Santoso, M.Kom.", "budi.santoso@und.ac.id", "081234010001", "Teknik Informatika"),
    ("0510028702", "Ir. Fajar Nugraha, M.T.", "fajar.nugraha@und.ac.id", "081234010002", "Teknik Informatika"),
    ("0510039003", "Siti Rahma, M.Kom.", "siti.rahma@und.ac.id", "081234010003", "Teknik Informatika"),
    ("0512048504", "Dr. Rina Wijaya, M.T.", "rina.wijaya@und.ac.id", "081234010004", "Sistem Informasi"),
    ("0512058605", "Dian Permatasari, M.MSI.", "dian.permatasari@und.ac.id", "081234010005", "Sistem Informasi"),
    ("0518078906", "Hendra Kusuma, M.Sc.", "hendra.kusuma@und.ac.id", "081234010006", "Sains Data"),
    ("0518089107", "Dr. Laila Fitriani, M.Si.", "laila.fitriani@und.ac.id", "081234010007", "Sains Data"),
    ("0521098208", "Ir. Dewi Kartika, M.T.", "dewi.kartika@und.ac.id", "081234010008", "Teknik Elektro"),
    ("0521108409", "Dr. Wahyu Hidayat, M.T.", "wahyu.hidayat@und.ac.id", "081234010009", "Teknik Elektro"),
    ("0525118610", "Dr. Agus Salim, M.M.", "agus.salim@und.ac.id", "081234010010", "Manajemen"),
    ("0525128811", "Rendra Pratama, M.B.A.", "rendra.pratama@und.ac.id", "081234010011", "Manajemen"),
)

# 11 Mata Kuliah berbeda (indeks i diampu khusus oleh LECTURERS_DATA[i])
# (kode_mk, nama_mk, sks, indeks_prodi)
COURSES_DATA = (
    ("IF301", "Pemrograman Web Lanjut", 3, 0),
    ("IF302", "Kecerdasan Buatan", 3, 0),
    ("IF303", "Keamanan Siber & Jaringan", 3, 0),
    ("SI201", "Arsitektur Sistem Enterprise", 3, 1),
    ("SI202", "Manajemen Proyek TI", 3, 1),
    ("SD301", "Pembelajaran Mesin", 3, 2),
    ("SD204", "Statistika Terapan", 2, 2),
    ("TE201", "Sistem Embedded & IoT", 3, 3),
    ("TE302", "Kendali Otomatis", 3, 3),
    ("MN201", "Manajemen Operasional", 3, 4),
    ("MN302", "Analisis Bisnis Digital", 2, 4),
)

# Kelas aktif: setiap mata kuliah memakai dosen dengan indeks yang sama (course_idx == lecturer_idx),
# dan setiap kelas mengambil 1 blok tepat 25 mahasiswa dari jurusan terkait.
# (course_idx, kode_kelas, jadwal, ruang, target_hadir, group_index_25)
ACTIVE_CLASSES_SPEC = (
    # Teknik Informatika — beberapa kelas per matkul, masing-masing 25 mahasiswa
    (0, "A", "Senin 08.00", "Lab Komputasi 1", 0.94, 0),   # IF301-A (25 mhs TI Angkatan 2023)
    (0, "B", "Selasa 10.00", "Lab Komputasi 2", 0.91, 1),  # IF301-B (25 mhs TI Angkatan 2024)
    (0, "C", "Rabu 13.00", "Lab Komputasi 3", 0.89, 2),    # IF301-C (25 mhs TI Angkatan 2025)
    (1, "A", "Selasa 08.00", "Lab AI Gedung A", 0.92, 0),  # IF302-A (25 mhs TI Angkatan 2023)
    (1, "B", "Kamis 10.00", "Lab AI Gedung A", 0.87, 1),   # IF302-B (25 mhs TI Angkatan 2024)
    (2, "A", "Rabu 08.00", "Lab Jaringan TI", 0.90, 0),    # IF303-A (25 mhs TI Angkatan 2023)
    (2, "B", "Kamis 13.00", "Lab Jaringan TI", 0.85, 1),   # IF303-B (25 mhs TI Angkatan 2024)
    (2, "C", "Jumat 08.00", "Lab Jaringan TI", 0.88, 2),   # IF303-C (25 mhs TI Angkatan 2025)
    # Sistem Informasi — 2 kelas per matkul, masing-masing 25 mahasiswa
    (3, "A", "Senin 10.00", "Gedung B R.201", 0.93, 0),    # SI201-A (25 mhs SI)
    (3, "B", "Rabu 10.00", "Gedung B R.202", 0.89, 1),     # SI201-B (25 mhs SI)
    (4, "A", "Selasa 13.00", "Gedung B R.204", 0.91, 0),   # SI202-A (25 mhs SI)
    (4, "B", "Kamis 08.00", "Gedung B R.205", 0.86, 1),    # SI202-B (25 mhs SI)
    # Sains Data — masing-masing 25 mahasiswa
    (5, "A", "Senin 13.00", "Lab Sains Data", 0.93, 0),    # SD301-A (25 mhs SD)
    (6, "A", "Jumat 09.00", "Gedung C R.102", 0.79, 0),    # SD204-A (25 mhs SD)
    # Teknik Elektro — masing-masing 25 mahasiswa
    (7, "A", "Selasa 09.00", "Lab Embedded & IoT", 0.91, 0),  # TE201-A (25 mhs TE)
    (8, "A", "Kamis 13.30", "Lab Kendali Gedung D", 0.84, 0), # TE302-A (25 mhs TE)
    # Manajemen — masing-masing 25 mahasiswa
    (9, "A", "Rabu 09.00", "Gedung E R.301", 0.90, 0),     # MN201-A (25 mhs MN)
    (10, "A", "Jumat 13.30", "Ruang Bisnis Digital", 0.88, 0), # MN302-A (25 mhs MN)
)

FIRST_NAMES = (
    "Adi", "Alya", "Andi", "Arif", "Ayu", "Bagas", "Bayu", "Bunga", "Citra", "Daffa",
    "Danu", "Dewi", "Dimas", "Dina", "Eka", "Fajar", "Farhan", "Fauzan", "Galih", "Gita",
    "Hana", "Ilham", "Indra", "Intan", "Joko", "Kartika", "Kevin", "Laras", "Lutfi", "Mega",
    "Nabila", "Nanda", "Naufal", "Putri", "Rafi", "Raka", "Rani", "Reza", "Rizka", "Salsa",
    "Sari", "Tegar", "Tiara", "Vina", "Wahyu", "Wulan", "Yoga", "Yusuf", "Zahra", "Zaki",
)

LAST_NAMES = (
    "Pratama", "Saputra", "Lestari", "Wibowo", "Nugroho", "Rahmawati", "Hidayat", "Setiawan",
    "Permana", "Anggraini", "Mahendra", "Kurniawan", "Wulandari", "Ramadhan", "Oktaviani",
    "Pradipta", "Hakim", "Savitri", "Maharani", "Adriansyah", "Puspita", "Azzahra", "Khairunnisa",
    "Widyaningrum", "Santoso", "Utami", "Kusuma", "Firmansyah", "Purnama", "Syahputra",
)

MEETINGS_COUNT = 14
TOPICS = (
    "Pengantar & Kontrak Perkuliahan",
    "Fondasi Teori & Kerangka Kerja",
    "Analisis Studi Kasus Industri",
    "Praktikum Terbimbing I",
    "Perancangan Arsitektur & Model",
    "Implementasi Prototipe Awal",
    "Evaluasi Tengah & Kuis Terstruktur",
    "Ujian Tengah Semester (UTS)",
    "Pendalaman Materi Lanjutan",
    "Integrasi Sistem & Optimasi",
    "Pengujian & Validasi Kualitas",
    "Presentasi Kemajuan Proyek",
    "Penyempurnaan & Review Akhir",
    "Ujian Akhir Semester (UAS)",
)

COMPOSITIONS = {
    0: (("Praktikum", "tugas", 25), ("Proyek Web", "lainnya", 20), ("UTS", "uts", 25), ("UAS", "uas", 30)),
    3: (("Tugas Kasus", "tugas", 30), ("UTS", "uts", 30), ("UAS", "uas", 40)),
    5: (("Eksperimen ML", "tugas", 30), ("Paper Review", "lainnya", 15), ("UTS", "uts", 25), ("UAS", "uas", 30)),
    7: (("Lab Hardware", "tugas", 35), ("UTS", "uts", 25), ("UAS", "uas", 40)),
}

# Dipetakan per course_idx (diterapkan ke kelas A tiap matkul agar data realistis & tidak berlebihan)
COURSE_ASSIGNMENTS = {
    0: (
        (3, "Rancang Bangun REST API Akademik", "praktikum", "Praktikum", 15, "dinilai"),
        (6, "Autentikasi Peran Berbasis Token", "tugas", "Praktikum", 10, "dinilai"),
        (10, "Proyek Dashboard Analitik Kampus", "proyek", "Proyek Web", 20, "menunggu"),
        (11, "Optimasi Performa & Pengujian UI", "tugas", None, 0, "terbuka"),
    ),
    1: (
        (4, "Implementasi Pencarian Heuristik A*", "praktikum", "Tugas", 10, "dinilai"),
        (9, "Klasifikasi Teks Berita Akademik", "proyek", "Tugas", 10, "menunggu"),
        (11, "Review Etika Kecerdasan Buatan", "tugas", None, 0, "terbuka"),
    ),
    2: (
        (4, "Audit Konfigurasi Firewall & VLAN", "praktikum", "Tugas", 10, "dinilai"),
        (9, "Simulasi Deteksi Intrusi Jaringan", "proyek", "Tugas", 10, "menunggu"),
        (11, "Laporan Keamanan Aplikasi Web", "tugas", None, 0, "terbuka"),
    ),
    3: (
        (4, "Pemodelan TOGAF Layanan Akademik", "tugas", "Tugas Kasus", 15, "dinilai"),
        (9, "Audit Integrasi ERP Kampus", "proyek", "Tugas Kasus", 15, "menunggu"),
        (11, "Proposal Transformasi Digital Fakultas", "tugas", None, 0, "terbuka"),
    ),
    4: (
        (5, "Work Breakdown Structure & Jadwal Proyek", "tugas", "Tugas", 10, "dinilai"),
        (10, "Analisis Risiko Proyek Implementasi", "tugas", "Tugas", 10, "terbuka"),
    ),
    5: (
        (4, "Eksplorasi Dataset & Feature Engineering", "praktikum", "Eksperimen ML", 15, "dinilai"),
        (9, "Evaluasi Model Prediksi Kelulusan", "proyek", "Eksperimen ML", 15, "menunggu"),
        (11, "Review Jurnal Pembelajaran Mesin Terapan", "tugas", "Paper Review", 15, "terbuka"),
    ),
    6: (
        (5, "Uji Hipotesis Data Survei Mahasiswa", "tugas", "Tugas", 10, "dinilai"),
        (10, "Regresi Berganda & Interpretasi Model", "kuis", "Tugas", 10, "terbuka"),
    ),
    7: (
        (4, "Simulasi Sensor Suhu & Kelembaban MQTT", "praktikum", "Lab Hardware", 20, "dinilai"),
        (9, "Rangkaian Monitoring Ruang Kelas Pintar", "proyek", "Lab Hardware", 15, "menunggu"),
        (11, "Laporan Kalibrasi Mikrokontroler", "tugas", None, 0, "terbuka"),
    ),
    8: (
        (5, "Simulasi Kontrol PID pada Sistem Motor", "praktikum", "Tugas", 20, "dinilai"),
        (10, "Analisis Kestabilan Sistem Lingkar Tertutup", "tugas", None, 0, "terbuka"),
    ),
    9: (
        (4, "Pemetaan Rantai Pasok & Kapasitas Layanan", "tugas", "Tugas", 20, "dinilai"),
        (10, "Studi Kasus Efisiensi Operasional UMKM", "proyek", None, 0, "terbuka"),
    ),
    10: (
        (5, "Analisis Funnel & Retensi Pelanggan Digital", "tugas", "Tugas", 20, "dinilai"),
        (10, "Presentasi Strategi Pertumbuhan Produk", "proyek", None, 0, "menunggu"),
    ),
}


def _build_unique_student_names(count: int, rng: random.Random) -> list[str]:
    # Nama depan terkenal untuk akun contoh utama tiap angkatan & jurusan
    featured = [
        "Bagas Saputra",
        "Alya Putri Rahmawati",
        "Citra Lestari",
        "Dimas Nugroho",
        "Eka Rahayu",
        "Fajar Hidayat",
        "Galih Permana",
        "Hana Oktaviani",
        "Indra Setiawan",
        "Kartika Sari",
        "Kevin Mahendra",
        "Laras Widyaningrum",
        "Arif Budiman",
        "Bunga Melati",
        "Daffa Pratama",
    ]
    pool = [
        f"{first} {last}"
        for first in FIRST_NAMES
        for last in LAST_NAMES
        if f"{first} {last}" not in featured
    ]
    rng.shuffle(pool)
    return (featured + pool)[:count]


def _make_user(username: str, full_name: str, email: str, role: str, pwd_hash: str) -> User:
    return User(
        username=username,
        full_name=full_name,
        email=email,
        role=role,
        password_hash=pwd_hash,
        is_enabled=True,
        must_change_password=False,
        session_version=1,
    )


def _populate_scores(rng, klass, members, meetings, plans, complete: bool):
    base = {member.id: rng.gauss(79, 8.5) for member in members}
    if members:
        base[members[0].id] = max(86, base[members[0].id])
    if len(members) > 4:
        base[members[-1].id] = min(61, base[members[-1].id])

    def mark(member):
        return round(min(98, max(38, base[member.id] + rng.gauss(0, 5.5))))

    components = {comp.name: comp for comp in klass.components}
    for number, title, kind, component_name, weight, state in plans:
        meeting = meetings[number - 1]
        if state == "terbuka":
            due = datetime.combine(today() + timedelta(days=2 + (number % 5)), time(23, 59))
        else:
            due = datetime.combine(meeting.date + timedelta(days=6), time(23, 59))

        item = Assignment(
            meeting=meeting,
            component=components.get(component_name),
            title=title,
            kind=kind,
            weight=weight,
            due_at=due,
            allow_late=True,
            status="aktif",
            published_at=min(now(), datetime.combine(meeting.date, time(8, 30))),
            created_by=klass.lecturer.user_id,
            description="Kerjakan sesuai rubrik perkuliahan lalu unggah laporan atau tautan repositori hasil kerja Anda.",
        )
        db.session.add(item)
        db.session.flush()

        submissions = []
        for idx, member in enumerate(members):
            if state == "terbuka" and (idx < 5 or rng.random() > 0.35):
                continue
            hours_before = rng.randint(2, 64) if state == "terbuka" else rng.randint(-4, 60)
            submitted_at = min(due - timedelta(hours=hours_before), now())
            submission = Submission(
                assignment=item,
                enrollment=member,
                answer="Laporan dan dokumentasi pengerjaan telah disiapkan pada tautan berikut.",
                link=f"https://repo.und.ac.id/tugas/{klass.course.code.lower()}/{member.student.nim}",
                submitted_at=submitted_at,
            )
            if state == "dinilai":
                submission.score = mark(member)
                submission.feedback = rng.choice(
                    (
                        "Analisis sudah sistematis dan rapi.",
                        "Implementasi baik, lengkapi bagian evaluasi.",
                        "Sangat baik, struktur dokumentasi jelas.",
                        "Perlu pendalaman pada bagian pembahasan.",
                    )
                )
                submission.graded_at = now()
                submission.graded_by = klass.lecturer.user_id
            submissions.append(submission)
        db.session.add_all(submissions)

    planned_components = {comp_name for _, _, _, comp_name, _, _ in plans if comp_name}
    score_rows = []
    for component in klass.components:
        if component.name in planned_components:
            continue
        if component.kind == "uas" and not complete:
            continue
        for member in members:
            score_rows.append(
                ComponentScore(
                    component=component,
                    enrollment=member,
                    score=mark(member),
                    updated_by=klass.lecturer.user_id,
                )
            )
    if score_rows:
        db.session.add_all(score_rows)
    db.session.flush()


def seed_campus() -> dict:
    if db.session.scalar(db.select(User.id).where(User.username == "admin.kampus")):
        return {"skipped": True, "reason": "Data kampus sudah tersedia (admin.kampus sudah ada)."}

    init_data()
    rng = random.Random(2026)
    settings.update({"app.institution": "Universitas Nusantara Digital"})

    admin_hash = generate_password_hash(ADMIN_PASSWORD)
    lecturer_hash = generate_password_hash(LECTURER_PASSWORD)
    student_hash = generate_password_hash(STUDENT_PASSWORD)

    # 1. Admin
    admin_users = [
        _make_user(username, full_name, email, "admin", admin_hash)
        for username, full_name, email in ADMINS
    ]

    # 2. Dosen (11 dosen berbeda, 1 dosen khusus untuk 1 mata kuliah)
    lecturers = []
    for nidn, name, email, phone, program in LECTURERS_DATA:
        lec = Lecturer(nidn=nidn, name=name, email=email, phone=phone, program=program, status="aktif")
        lec.user = _make_user(nidn, name, email, "dosen", lecturer_hash)
        lecturers.append(lec)

    # 3. Mahasiswa (200 mahasiswa aktif tersebar di 5 jurusan & 3 angkatan: 2023, 2024, 2025)
    total_students = sum(sum(counts) for _, _, counts in PROGRAMS)
    names_iter = iter(_build_unique_student_names(total_students, rng))

    students: list[Student] = []
    students_by_program: dict[int, list[Student]] = {i: [] for i in range(len(PROGRAMS))}
    global_seq = 0
    for prog_idx, (prog_code, prog_name, cohort_counts) in enumerate(PROGRAMS):
        for entry_year, count in zip((2023, 2024, 2025), cohort_counts):
            for seq in range(1, count + 1):
                global_seq += 1
                name = next(names_iter)
                nim = f"{str(entry_year)[2:]}{prog_code}{seq:03d}"
                email = f"mhs.{nim}@student.und.ac.id"
                phone = f"0857{entry_year}{global_seq:04d}"
                student = Student(
                    nim=nim,
                    name=name,
                    email=email,
                    phone=phone,
                    program=prog_name,
                    entry_year=entry_year,
                    status="aktif",
                )
                student.user = _make_user(nim, name, email, "mahasiswa", student_hash)
                students.append(student)
                students_by_program[prog_idx].append(student)

    # Bagi setiap jurusan ke blok kelas berukuran TEPAT 25 mahasiswa
    program_groups: dict[int, list[list[Student]]] = {}
    for prog_idx, prog_students in students_by_program.items():
        assert len(prog_students) % CLASS_SIZE == 0, f"Jumlah mhs prodi {prog_idx} bukan kelipatan {CLASS_SIZE}"
        program_groups[prog_idx] = [
            prog_students[i : i + CLASS_SIZE]
            for i in range(0, len(prog_students), CLASS_SIZE)
        ]

    # 4. Mata Kuliah & Semester
    courses = [Course(code=code, name=name, credits=sks) for code, name, sks, _ in COURSES_DATA]

    start = today() - timedelta(days=72)
    past_sem = Semester(
        code="2025-GENAP",
        name="Genap 2025/2026",
        start_date=start - timedelta(days=180),
        end_date=start - timedelta(days=28),
        is_active=False,
    )
    active_sem = Semester(
        code="2026-GASAL",
        name="Gasal 2026/2027",
        start_date=start,
        end_date=start + timedelta(days=135),
        is_active=True,
    )

    db.session.add_all([*admin_users, *lecturers, *students, *courses, past_sem, active_sem])
    db.session.flush()

    # 5. Kelas Aktif (18 kelas x 25 mahasiswa, setiap matkul dosennya berbeda)
    present_factor = {
        student.id: rng.choice((1.04, 1.02, 1.0, 0.99, 0.97, 0.94, 0.72))
        for student in students
    }
    # Mahasiswa pertama tiap blok dibuat sehat kehadirannya; mahasiswa terakhir tiap blok dibuat berisiko agar alert muncul
    for groups in program_groups.values():
        for grp in groups:
            present_factor[grp[0].id] = 0.98
            present_factor[grp[-1].id] = 0.65

    built_class_ids: list[int] = []
    for class_idx, (course_idx, code, schedule, room, base_rate, group_idx) in enumerate(ACTIVE_CLASSES_SPEC):
        prog_idx = COURSES_DATA[course_idx][3]
        roster = program_groups[prog_idx][group_idx]
        assert len(roster) == CLASS_SIZE

        klass = Class(
            course=courses[course_idx],
            semester=active_sem,
            lecturer=lecturers[course_idx],  # Setiap mata kuliah diampu oleh dosen berbeda
            code=code,
            schedule=schedule,
            room=room,
            capacity=30,
        )
        db.session.add(klass)

        members = [Enrollment(klass=klass, student=s) for s in roster]
        db.session.add_all(members)

        if course_idx in COMPOSITIONS:
            klass.components = [
                GradeComponent(name=name, kind=kind, weight=weight, position=pos)
                for pos, (name, kind, weight) in enumerate(COMPOSITIONS[course_idx], 1)
            ]
        else:
            grading.add_default_components(klass)

        first_day = start + timedelta(days=class_idx % 5)
        meetings = []
        attendance_rows = []
        for m_idx in range(MEETINGS_COUNT):
            m_date = first_day + timedelta(weeks=m_idx)
            passed = m_date < today()
            # Sisakan 1 pertemuan terbaru yang belum diisi presensinya di 4 kelas agar dosen melihat pekerjaan presensi
            unfinished_slot = class_idx in (0, 3, 8, 13) and passed and (m_date + timedelta(weeks=1) >= today())
            held = passed and not unfinished_slot
            meeting = Meeting(
                klass=klass,
                number=m_idx + 1,
                date=m_date,
                topic=TOPICS[m_idx],
                status="berlangsung" if held else "terjadwal",
            )
            meetings.append(meeting)
            db.session.add(meeting)
            if held:
                for member in members:
                    prob = min(0.99, max(0.35, base_rate * present_factor[member.student.id]))
                    is_present = rng.random() < prob
                    att_status = "hadir" if is_present else rng.choice(("alpa", "alpa", "izin", "sakit"))
                    attendance_rows.append(
                        Attendance(
                            meeting=meeting,
                            enrollment=member,
                            status=att_status,
                            arrived_at=time(8, rng.randint(0, 15)) if is_present else None,
                            note={"izin": "Surat izin kegiatan kampus", "sakit": "Surat keterangan dokter"}.get(att_status),
                        )
                    )
        if attendance_rows:
            db.session.add_all(attendance_rows)
        db.session.flush()

        # Beri tugas penuh pada kelas A (dan sebagian tugas ringan di kelas B/C agar mahasiswa B/C juga punya tugas aktif)
        plans = COURSE_ASSIGNMENTS.get(course_idx, ()) if code == "A" else COURSE_ASSIGNMENTS.get(course_idx, ())[-2:]
        _populate_scores(
            rng,
            klass,
            members,
            meetings,
            plans,
            complete=(class_idx % 3 != 1),
        )
        built_class_ids.append(klass.id)

    # 6. 2 Kelas Riwayat Semester Lampau (tetap 25 mahasiswa per kelas & dosen sesuai matkulnya)
    past_specs = (
        (0, "A", "Senin 08.00", "Lab Komputasi 1", 0, 0),  # IF301-A (TI 2023, 25 mhs)
        (3, "A", "Rabu 10.00", "Gedung B R.201", 1, 0),    # SI201-A (SI grup 0, 25 mhs)
    )
    for course_idx, code, schedule, room, prog_idx, group_idx in past_specs:
        roster = program_groups[prog_idx][group_idx]
        assert len(roster) == CLASS_SIZE
        old_class = Class(
            course=courses[course_idx],
            semester=past_sem,
            lecturer=lecturers[course_idx],
            code=code,
            schedule=schedule,
            room=room,
            capacity=30,
        )
        grading.add_default_components(old_class)
        db.session.add(old_class)
        old_members = [Enrollment(klass=old_class, student=s) for s in roster]
        db.session.add_all(old_members)
        db.session.flush()
        _populate_scores(rng, old_class, old_members, [], (), complete=True)
        built_class_ids.append(old_class.id)

    grading.recalculate(built_class_ids, "manual")
    db.session.flush()
    alerts.check_all()
    audit.record(
        "crud",
        "seed_campus",
        "Database kampus Universitas Nusantara Digital dibuat (5 jurusan, 3 angkatan, 25 mhs/kelas, 11 matkul 11 dosen berbeda)",
        actor="terminal",
    )
    db.session.commit()

    return {
        "skipped": False,
        "admins": len(admin_users),
        "lecturers": len(lecturers),
        "students": len(students),
        "courses": len(courses),
        "active_classes": len(ACTIVE_CLASSES_SPEC),
        "total_classes": len(built_class_ids),
        "students_per_class": CLASS_SIZE,
    }


def ensure_database_exists(reset: bool = False) -> str:
    """Pastikan database target pada .env tersedia (atau buat ulang bila --reset)."""
    import pymysql
    from dotenv import load_dotenv

    load_dotenv(ROOT / ".env")
    host = os.environ.get("DB_HOST", "127.0.0.1")
    port = int(os.environ.get("DB_PORT", "3306"))
    user = os.environ.get("DB_USER", "root")
    password = os.environ.get("DB_PASSWORD", "")
    db_name = os.environ.get("DB_NAME", "saas_kampus_db")

    if not db_name.replace("_", "").isalnum():
        raise ValueError(f"Nama database tidak valid: {db_name!r}")

    conn = pymysql.connect(host=host, port=port, user=user, password=password)
    try:
        with conn.cursor() as cur:
            if reset:
                cur.execute(f"DROP DATABASE IF EXISTS `{db_name}`")
            cur.execute(
                f"CREATE DATABASE IF NOT EXISTS `{db_name}` "
                "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
            )
        conn.commit()
    finally:
        conn.close()
    return db_name


def main() -> int:
    parser = argparse.ArgumentParser(description="Buat & isi database kampus SAAS.")
    parser.add_argument("--reset", action="store_true", help="Hapus lalu buat ulang database dari awal.")
    args = parser.parse_args()

    from flask_migrate import upgrade
    from application.services import accounts

    db_name = ensure_database_exists(reset=args.reset)
    app = create_app()
    with app.app_context():
        upgrade()
        result = seed_campus()

        # Verifikasi ketat semua persyaratan
        by_role = {
            role: db.session.scalar(db.select(db.func.count(User.id)).where(User.role == role))
            for role in ("admin", "dosen", "mahasiswa")
        }
        by_cohort = {
            year: db.session.scalar(
                db.select(db.func.count(Student.id)).where(Student.entry_year == year)
            )
            for year in (2023, 2024, 2025)
        }
        by_program = {
            prog_name: db.session.scalar(
                db.select(db.func.count(Student.id)).where(Student.program == prog_name)
            )
            for _, prog_name, _ in PROGRAMS
        }

        # Pastikan SEMUA kelas berisi tepat 25 mahasiswa
        class_sizes = db.session.execute(
            db.select(Class.id, Course.code, Class.code, db.func.count(Enrollment.id))
            .join(Course, Class.course_id == Course.id)
            .join(Enrollment, Enrollment.class_id == Class.id)
            .group_by(Class.id, Course.code, Class.code)
        ).all()
        assert all(cnt == CLASS_SIZE for _, _, _, cnt in class_sizes), f"Ada kelas tidak 25 mhs: {class_sizes}"

        # Pastikan SEMUA mata kuliah diampu oleh dosen berbeda (1 matkul = 1 dosen unik)
        course_lecturer_pairs = db.session.execute(
            db.select(Course.code, Class.lecturer_id)
            .join(Class, Class.course_id == Course.id)
            .distinct()
        ).all()
        lecturer_to_courses: dict[int, set[str]] = {}
        for course_code, lec_id in course_lecturer_pairs:
            lecturer_to_courses.setdefault(lec_id, set()).add(course_code)
        assert all(len(cset) == 1 for cset in lecturer_to_courses.values()), (
            f"Ada dosen mengampu lebih dari 1 matkul: {lecturer_to_courses}"
        )

        # Verifikasi login sampel semua peran & angkatan
        checks = []
        for username, pwd in (
            ("admin.kampus", ADMIN_PASSWORD),
            ("0510018801", LECTURER_PASSWORD),
            ("0510028702", LECTURER_PASSWORD),
            ("0510039003", LECTURER_PASSWORD),
            ("2301001", STUDENT_PASSWORD),
            ("2401001", STUDENT_PASSWORD),
            ("2501001", STUDENT_PASSWORD),
        ):
            authed = accounts.authenticate(username, pwd)
            assert authed is not None, f"Gagal login untuk akun {username}"
            checks.append(f"{authed.username}({authed.role})")
        db.session.commit()

        print(f"DATABASE={db_name}")
        print(f"SEED_RESULT={result}")
        print(f"USERS_BY_ROLE={by_role}")
        print(f"STUDENTS_BY_COHORT={by_cohort}")
        print(f"STUDENTS_BY_PROGRAM={by_program}")
        print(f"ALL_CLASSES_EXACT_25={len(class_sizes)} classes verified")
        print(f"UNIQUE_LECTURER_PER_COURSE={len(lecturer_to_courses)} courses x 1 unique lecturer verified")
        print(f"AUTH_VERIFIED={', '.join(checks)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
