# DATABASE ANALYSIS — SMART ACADEMIC AUTOMATION SYSTEM (SAAS)

**Engine & Karakter:** MySQL 8.0+ / MariaDB 10.11+, InnoDB, `utf8mb4`  
**ORM & Migrasi:** SQLAlchemy 2.0 + Flask-Migrate (Alembic) di `database/migrations/`  
**Total Tabel:** **26 Tabel Aplikasi** (+ `alembic_version`)  
**Zona Waktu Penyimpanan:** Seluruh kolom `DATETIME` dan `DATE` menyimpan waktu lokal `Asia/Jakarta` (WIB) tanpa offset (`tzinfo=None`), dikelola terpusat oleh `application/utils/clock.py`.  
**Status Audit:** Read-Only (Tidak ada perubahan skema atau data pada tahap audit).

---

## 1. Diagram Relasi Entitas (Physical ERD Overview)

```mermaid
erDiagram
    users ||--o| user_preferences : "memiliki (CASCADE)"
    users ||--o| students : "terhubung akun (SET NULL)"
    users ||--o| lecturers : "terhubung akun (SET NULL)"
    users ||--o{ activity_logs : "mencatat (SET NULL)"
    users ||--o{ notifications : "menerima in_app (CASCADE)"
    users ||--o{ imports : "mengunggah (SET NULL)"

    semesters ||--o{ classes : "memuat (RESTRICT)"
    courses ||--o{ classes : "dibuka sebagai (RESTRICT)"
    lecturers ||--o{ classes : "mengampu (RESTRICT)"

    classes ||--o{ enrollments : "diikuti (RESTRICT)"
    students ||--o{ enrollments : "mendaftar (RESTRICT)"

    classes ||--o{ grade_components : "memiliki komposisi (CASCADE)"
    classes ||--o{ meetings : "memiliki pertemuan (RESTRICT)"
    classes ||--o{ imports : "target berkas (SET NULL)"

    meetings ||--o{ attendance : "mencatat hadir (RESTRICT)"
    enrollments ||--o{ attendance : "kehadiran peserta (RESTRICT)"

    meetings ||--o{ assignments : "memuat tugas (RESTRICT)"
    grade_components ||--o{ assignments : "bobot tugas (RESTRICT)"
    grade_components ||--o{ component_scores : "nilai manual (RESTRICT)"

    assignments ||--o{ submissions : "pengumpulan (RESTRICT)"
    enrollments ||--o{ submissions : "dikumpulkan oleh (RESTRICT)"
    enrollments ||--o{ component_scores : "skor komponen (RESTRICT)"
    enrollments ||--o| grades : "nilai akhir (RESTRICT)"
    enrollments ||--o{ grade_history : "riwayat nilai (RESTRICT)"

    students ||--o{ alerts : "peringatan mhs (CASCADE)"
    classes ||--o{ alerts : "peringatan kelas (CASCADE)"
    alerts ||--o{ notifications : "memicu kabar (CASCADE)"
    notifications ||--o{ notification_logs : "percobaan SMTP (CASCADE)"

    automation_jobs ||--o{ automation_logs : "riwayat eksekusi (CASCADE)"
```

---

## 2. Konvensi Penamaan Constraint (`application/extensions.py`)

Seluruh constraint database memiliki nama deterministik sehingga aman untuk migrasi Alembic di MySQL/MariaDB:
- Primary Key: `pk_<table_name>`
- Foreign Key: `fk_<table_name>_<column_name>`
- Unique Constraint: `uq_<table_name>_<column_0_N_name>`
- Check Constraint: `ck_<table_name>_<constraint_name>`
- Index: `ix_<table_name>_<column_0_N_name>`

---

## 3. Analisis Mendalam Seluruh 26 Tabel

### A. Domain Identitas, Akun & Master Manusia (4 Tabel)

| Tabel | Primary Key | Foreign Keys (`ondelete`) | Unique Constraints | Check Constraints | Index Non-Unik | Catatan Penting |
|---|---|---|---|---|---|---|
| `users` | `id` (INT) | - | `username`, `email` | `role IN ('admin', 'dosen', 'mahasiswa')` | `ix_users_role` (`role`) | Menyimpan `password_hash` (`scrypt`), `session_version` (invalidasi sesi global), `failed_logins`, `locked_until`, `must_change_password`, `photo` (nama file di `data/foto`). |
| `user_preferences` | `user_id` (INT, non-auto) | `user_id -> users.id` (`CASCADE`) | - | `theme IN ('sistem','terang','gelap')`, `motion IN ('aktif','minimal','nonaktif')` | - | `motion = NULL` berarti mengikuti default peran (`dosen` = `minimal`, lainnya = `aktif`). Menyimpan `sound_enabled` & `browser_enabled`. |
| `students` | `id` (INT) | `user_id -> users.id` (`SET NULL`) | `nim`, `email`, `user_id` | `status IN ('aktif','cuti','lulus','nonaktif')` | `name`, `program`, `entry_year`, `status` | Akun pengguna boleh belum dibuat (`user_id = NULL`). Bila akun `User` dihapus dari halaman Pengguna, data akademik mahasiswa tetap utuh. |
| `lecturers` | `id` (INT) | `user_id -> users.id` (`SET NULL`) | `nidn`, `email`, `user_id` | `status IN ('aktif','nonaktif')` | `name`, `status` | Sama seperti `students`; relasi 1-ke-0..1 dengan `users`. |

### B. Domain Kurikulum, Kelas & Pendaftaran (4 Tabel)

| Tabel | Primary Key | Foreign Keys (`ondelete`) | Unique Constraints | Check Constraints | Index Non-Unik | Catatan Penting |
|---|---|---|---|---|---|---|
| `semesters` | `id` (INT) | - | `code` | `end_date > start_date` | `is_active` | Aturan aplikasi menjaga tepat satu semester berstatus `is_active = True`. |
| `courses` | `id` (INT) | - | `code` | `credits BETWEEN 1 AND 6` | `name` | Dosen pengampu tidak disimpan di `courses`, melainkan di `classes` agar satu MK dapat memiliki banyak kelas paralel. |
| `classes` | `id` (INT) | `course_id -> courses.id` (`RESTRICT`), `semester_id -> semesters.id` (`RESTRICT`), `lecturer_id -> lecturers.id` (`RESTRICT`) | `(course_id, semester_id, code)` | `capacity BETWEEN 1 AND 500` | `semester_id`, `lecturer_id` | Dikunci dengan `SELECT ... FOR UPDATE` saat pendaftaran peserta (`academic.enroll`) dan perhitungan nilai (`grading.recalculate`). |
| `enrollments` | `id` (INT) | `class_id -> classes.id` (`RESTRICT`), `student_id -> students.id` (`RESTRICT`) | `(class_id, student_id)` | - | `student_id` | Service layer juga mencegah mahasiswa mengambil mata kuliah (`course_id`) yang sama di kelas paralel berbeda pada semester yang sama. |

### C. Domain Pertemuan & Presensi (2 Tabel)

| Tabel | Primary Key | Foreign Keys (`ondelete`) | Unique Constraints | Check Constraints | Index Non-Unik | Catatan Penting |
|---|---|---|---|---|---|---|
| `meetings` | `id` (INT) | `class_id -> classes.id` (`RESTRICT`) | `(class_id, number)` | `number BETWEEN 1 AND 32`, `status IN ('terjadwal','berlangsung','batal')` | `date` | Hanya pertemuan dengan `status = 'berlangsung'` dan `date <= today()` yang menjadi pembagi perhitungan kehadiran. |
| `attendance` | `id` (INT) | `meeting_id -> meetings.id` (`RESTRICT`), `enrollment_id -> enrollments.id` (`RESTRICT`), `recorded_by -> users.id` (`SET NULL`) | `(meeting_id, enrollment_id)` | `status IN ('hadir','izin','sakit','alpa')` | `enrollment_id` | Memiliki kolom `arrived_at` (`TIME`, hanya terisi bila `status = 'hadir'`) dan `note` (`VARCHAR(160)`). |

### D. Domain Komposisi Nilai, Tugas, Pengumpulan & Nilai Akhir (7 Tabel)

| Tabel | Primary Key | Foreign Keys (`ondelete`) | Unique Constraints | Check Constraints | Index Non-Unik | Catatan Penting |
|---|---|---|---|---|---|---|
| `grade_components` | `id` (INT) | `class_id -> classes.id` (`CASCADE`) | `(class_id, name)` | `kind IN ('tugas','uts','uas','lainnya')`, `weight > 0 AND weight <= 100` | - | Total `weight` seluruh komponen dalam satu kelas dijaga `100.00%` oleh `grading.save_components`. |
| `component_scores` | `id` (INT) | `component_id -> grade_components.id` (`RESTRICT`), `enrollment_id -> enrollments.id` (`RESTRICT`), `updated_by -> users.id` (`SET NULL`) | `(component_id, enrollment_id)` | `score BETWEEN 0 AND 100` | `enrollment_id` | Tidak adanya baris berarti **belum dinilai** (bukan `0`). Hanya untuk komponen tanpa tugas. |
| `assignments` | `id` (INT) | `meeting_id -> meetings.id` (`RESTRICT`), `component_id -> grade_components.id` (`RESTRICT`, nullable), `created_by -> users.id` (`SET NULL`) | - | `kind IN ('tugas','kuis','praktikum','proyek','presentasi')`, `status IN ('draf','aktif','ditutup')`, `weight BETWEEN 0 AND 100`, `(component_id IS NULL AND weight = 0) OR (component_id IS NOT NULL AND weight > 0)` | `meeting_id`, `component_id`, `(status, due_at)` | `weight` merupakan poin persentase langsung terhadap nilai akhir (misal komponen Tugas 40% dipecah menjadi 3 tugas: 10% + 15% + 15%). |
| `submissions` | `id` (INT) | `assignment_id -> assignments.id` (`RESTRICT`), `enrollment_id -> enrollments.id` (`RESTRICT`), `graded_by -> users.id` (`SET NULL`) | `(assignment_id, enrollment_id)` | `score IS NULL OR score BETWEEN 0 AND 100` | `enrollment_id` | Menyimpan jawaban teks (`TEXT`), `link`, `file_path` acak di `data/pengumpulan/<assignment_id>/`, `file_name` asli, nilai, dan feedback. Dikunci `FOR UPDATE` saat submit. |
| `grades` | `id` (INT) | `enrollment_id -> enrollments.id` (`RESTRICT`), `updated_by -> users.id` (`SET NULL`) | `enrollment_id` | `final_score BETWEEN 0 AND 100` | `letter` | Tabel hasil materialisasi perhitungan nilai akhir (`final_score`, `letter`, `is_passed`). Kosong (`NULL`) selama masih ada komponen yang belum lengkap. |
| `grade_history` | `id` (INT) | `enrollment_id -> enrollments.id` (`RESTRICT`), `changed_by -> users.id` (`SET NULL`) | - | `source IN ('manual','tugas','berkas','komposisi')` | `(enrollment_id, id)` | Append-only audit log setiap perubahan skor komponen, tugas, atau nilai akhir. |
| `grade_scales` | `id` (INT) | - | `letter`, `min_score` | - | - | Skala nilai huruf global (default: `A>=85 Lulus`, `B>=70 Lulus`, `C>=56 Lulus`, `D>=45 Gagal`, `E>=0 Gagal`). |

### E. Domain Peringatan (Alerts) & Notifikasi (3 Tabel)

| Tabel | Primary Key | Foreign Keys (`ondelete`) | Unique Constraints | Check Constraints | Index Non-Unik | Catatan Penting |
|---|---|---|---|---|---|---|
| `alerts` | `id` (INT) | `student_id -> students.id` (`CASCADE`), `class_id -> classes.id` (`CASCADE`), `acknowledged_by -> users.id` (`SET NULL`), `resolved_by -> users.id` (`SET NULL`) | `open_key` | `priority IN ('critical','warning','information','recovery')`, `status IN ('active','acknowledged','resolved')` | `rule`, `dedup_key`, `student_id`, `class_id`, `(status, priority)` | **Desain Idempoten Cerdas:** `open_key` bernilai sama dengan `dedup_key` selama alert terbuka, lalu diubah menjadi `NULL` saat `resolved`. Karena MySQL mengizinkan banyak nilai `NULL` pada kolom `UNIQUE`, database secara fisik menolak duplikasi alert terbuka sekaligus tetap menyimpan seluruh riwayat alert selesai. |
| `notifications` | `id` (INT) | `alert_id -> alerts.id` (`CASCADE`), `user_id -> users.id` (`CASCADE`) | `dedup_key` | `channel IN ('in_app','email')`, `status IN ('pending','sent','failed','retrying')`, `category IN ('kehadiran','nilai','tugas','sistem')` | `alert_id`, `(user_id, channel, read_at)`, `(channel, status, next_attempt_at)` | Menyatukan kotak masuk `in_app` dan antrean pengiriman `email` (dengan mekanisme *lease lock* `claimed_until` dan `dedup_key` untuk pengingat tugas). **Penting:** Kolom `link` menyimpan path URL relatif berbahasa Indonesia (mis. `/tugas/4`, `/alert?id=2`, `/otomatisasi#berkas`, `/kelas/1#nilai`). |
| `notification_logs` | `id` (INT) | `notification_id -> notifications.id` (`CASCADE`) | - | - | `notification_id` | Mencatat setiap percobaan pengiriman SMTP (`attempt`, `status`, `error`). |

### F. Domain Otomatisasi, Worker & Sistem (6 Tabel)

| Tabel | Primary Key | Foreign Keys (`ondelete`) | Unique Constraints | Check Constraints | Index Non-Unik | Catatan Penting |
|---|---|---|---|---|---|---|
| `automation_jobs` | `id` (INT) | - | `code` | `schedule_type IN ('daily','interval')`, `(daily & run_time != NULL) OR (interval & interval_minutes != NULL)` | - | Menyimpan konfigurasi 8 job worker (`attendance_check`, `alert_check`, `file_import`, `assignment_reminder`, `email_dispatch`, `daily_report`, `health_check`, `backup`). |
| `automation_logs` | `id` (INT) | `job_id -> automation_jobs.id` (`CASCADE`), `requested_by -> users.id` (`SET NULL`) | `run_key` | `status IN ('queued','running','success','failed')`, `trigger_type IN ('schedule','manual','retry','catchup')` | `(job_id, created_at)`, `(status, not_before)` | `run_key` unik (mis. `attendance_check@2026-12-27 08:00` atau `#2` untuk retry) mencegah satu jadwal tereksekusi ganda. Log `schedule` yang idle (`"Tidak ada yang perlu dikerjakan"`) dipangkas otomatis hingga menyisakan eksekusi idle terakhir per job. |
| `worker_heartbeats` | `id` (INT) | - | `name` | - | - | Diperbarui setiap 15 detik oleh worker; web menganggap worker `online` bila `last_beat_at` berusia `< 60` detik. |
| `imports` | `id` (INT) | `user_id -> users.id` (`SET NULL`), `class_id -> classes.id` (`SET NULL`) | - | `status IN ('validated','committed','rejected')`, `kind IN ('mahasiswa','nilai','presensi')`, `source IN ('web','folder')` | `kind` | Kolom JSON `rows` menyimpan baris tervalidasi sementara sebelum `commit` (dikosongkan menjadi `NULL` setelah `committed`), sedangkan `errors` dan nama berkas `report` tetap disimpan. |
| `activity_logs` | `id` (INT) | `user_id -> users.id` (`SET NULL`) | - | `category IN ('login','crud','import','export','automation','error')` | `created_at`, `(category, created_at)` | Audit trail permanen; menyimpan snapshot string `actor` dan `ip_address` sehingga tetap terbaca walaupun akun `User` dihapus. |
| `system_settings` | `key` (VARCHAR(60)) | `updated_by -> users.id` (`SET NULL`) | - | - | - | Key-value override di atas nilai default bertipe pada `services/settings.py` (18 kunci pengaturan). |

---

## 4. Analisis Riwayat Migrasi Alembic

1. **`e81f57c4ca98_skema_awal.py` (Skema v2 Awal):**
   - Membangun 20 tabel awal termasuk `grades` dengan kolom statis `assignment`, `midterm`, `final_exam`.
2. **`9fbd34849a62_v3_komponen_nilai_dan_tugas.py` (Upgrade v2 -> v3):**
   - Menambahkan 6 tabel baru (`user_preferences`, `grade_components`, `assignments`, `component_scores`, `grade_history`, `submissions`) serta kolom baru pada `attendance` (`arrived_at`), `imports` (`kind`, `source`, `class_id`, `report`), `meetings` (`description`), `notifications` (`category`, `source`, `dedup_key`), dan `users` (`photo`).
   - Dirancang **idempoten untuk MySQL** (memeriksa keberadaan tabel/kolom/index/constraint melalui `information_schema` & SQLAlchemy inspector sebelum mengeksekusi DDL karena MySQL melakukan *implicit commit* pada DDL).
   - Memigrasikan seluruh nilai lama `assignment`, `midterm`, `final_exam` ke `grade_components` + `component_scores` dan memverifikasi kesamaan jumlah baris (`moved < expected` membatalkan penghapusan kolom lama) sebelum menghapus ketiga kolom lama dari `grades`.

---

## 5. Kesimpulan Database untuk Modernisasi React

- **Zero Schema Destruction / Zero Unnecessary Migration:** Seluruh 26 tabel sudah sangat ternormalisasi, mendukung fitur komposisi nilai fleksibel, tugas per pertemuan, preferensi tema/animasi per pengguna, foto profil, alert idempoten, dan antrean otomatisasi.
- **Tidak ada perubahan database yang diperlukan** untuk mendukung seluruh fitur frontend React, dashboard per peran, maupun visualisasi 3D berbasis data aktual.
