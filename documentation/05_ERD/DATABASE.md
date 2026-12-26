# Database Documentation

Berkas ini dibuat oleh `scripts/generate_docs.py`. Ubah kodenya, lalu jalankan ulang skrip.

26 tabel InnoDB, utf8mb4. Diagram terkait: SAAS-D06.

Kunci tamu bersifat RESTRICT agar riwayat akademik tidak terhapus. Kolom pencatat pengguna bersifat SET NULL agar log tetap ada setelah akun dihapus.

| Tabel | Kegunaan |
|---|---|
| `automation_jobs` | Jadwal job |
| `courses` | Mata kuliah dan SKS |
| `grade_scales` | Kategori nilai huruf |
| `semesters` | Periode akademik. Satu aktif |
| `users` | Akun login |
| `worker_heartbeats` | Tanda hidup worker |
| `activity_logs` | Jejak aktivitas |
| `automation_logs` | Antrean dan riwayat eksekusi |
| `lecturers` | Data dosen |
| `students` | Data mahasiswa |
| `system_settings` | Pengaturan aktif |
| `user_preferences` | Tema, animasi, dan suara per pengguna |
| `classes` | Kelas per semester beserta dosennya |
| `alerts` | Alert dan riwayatnya |
| `enrollments` | Pendaftaran mahasiswa ke kelas |
| `grade_components` | Komposisi nilai per kelas |
| `imports` | Berkas mahasiswa, nilai, dan presensi yang diperiksa |
| `meetings` | Pertemuan kelas |
| `assignments` | Tugas per pertemuan |
| `attendance` | Status hadir per peserta per pertemuan |
| `component_scores` | Nilai per komponen per peserta |
| `grade_history` | Riwayat perubahan nilai |
| `grades` | Nilai akhir per pendaftaran |
| `notifications` | Notifikasi in-app dan email |
| `notification_logs` | Riwayat percobaan kirim email |
| `submissions` | Pengumpulan dan penilaian tugas |

## automation_jobs

| Kolom | Tipe | Wajib | Kunci |
|---|---|---|---|
| `id` | INTEGER | ya | PK |
| `code` | VARCHAR(40) | ya | unik |
| `name` | VARCHAR(80) | ya |  |
| `description` | VARCHAR(255) | ya |  |
| `schedule_type` | VARCHAR(10) | ya |  |
| `run_time` | VARCHAR(5) | tidak |  |
| `interval_minutes` | SMALLINT | tidak |  |
| `is_enabled` | BOOL | ya |  |
| `max_retries` | SMALLINT | ya |  |
| `retry_delay_seconds` | INTEGER | ya |  |
| `next_run_at` | DATETIME | tidak |  |
| `created_at` | DATETIME | ya |  |
| `updated_at` | DATETIME | ya |  |

- Pemeriksaan: `(schedule_type = 'daily' AND run_time IS NOT NULL) OR (schedule_type = 'interval' AND interval_minutes IS NOT NULL)`
- Pemeriksaan: `schedule_type IN ('daily', 'interval')`

## courses

| Kolom | Tipe | Wajib | Kunci |
|---|---|---|---|
| `id` | INTEGER | ya | PK |
| `code` | VARCHAR(20) | ya | unik |
| `name` | VARCHAR(120) | ya |  |
| `credits` | SMALLINT | ya |  |
| `is_active` | BOOL | ya |  |
| `created_at` | DATETIME | ya |  |
| `updated_at` | DATETIME | ya |  |

- Indeks: name
- Pemeriksaan: `credits BETWEEN 1 AND 6`

## grade_scales

| Kolom | Tipe | Wajib | Kunci |
|---|---|---|---|
| `id` | INTEGER | ya | PK |
| `letter` | VARCHAR(3) | ya | unik |
| `min_score` | NUMERIC(5, 2) | ya | unik |
| `is_passing` | BOOL | ya |  |
| `created_at` | DATETIME | ya |  |
| `updated_at` | DATETIME | ya |  |


## semesters

| Kolom | Tipe | Wajib | Kunci |
|---|---|---|---|
| `id` | INTEGER | ya | PK |
| `code` | VARCHAR(10) | ya | unik |
| `name` | VARCHAR(60) | ya |  |
| `start_date` | DATE | ya |  |
| `end_date` | DATE | ya |  |
| `is_active` | BOOL | ya |  |
| `created_at` | DATETIME | ya |  |
| `updated_at` | DATETIME | ya |  |

- Indeks: is_active
- Pemeriksaan: `end_date > start_date`

## users

| Kolom | Tipe | Wajib | Kunci |
|---|---|---|---|
| `id` | INTEGER | ya | PK |
| `username` | VARCHAR(50) | ya | unik |
| `full_name` | VARCHAR(120) | ya |  |
| `email` | VARCHAR(120) | tidak | unik |
| `role` | VARCHAR(20) | ya |  |
| `password_hash` | VARCHAR(255) | ya |  |
| `is_enabled` | BOOL | ya |  |
| `must_change_password` | BOOL | ya |  |
| `session_version` | INTEGER | ya |  |
| `failed_logins` | INTEGER | ya |  |
| `locked_until` | DATETIME | tidak |  |
| `last_login_at` | DATETIME | tidak |  |
| `photo` | VARCHAR(80) | tidak |  |
| `created_at` | DATETIME | ya |  |
| `updated_at` | DATETIME | ya |  |

- Indeks: role
- Pemeriksaan: `role IN ('admin', 'dosen', 'mahasiswa')`

## worker_heartbeats

| Kolom | Tipe | Wajib | Kunci |
|---|---|---|---|
| `id` | INTEGER | ya | PK |
| `name` | VARCHAR(40) | ya | unik |
| `host` | VARCHAR(80) | ya |  |
| `pid` | INTEGER | ya |  |
| `started_at` | DATETIME | ya |  |
| `last_beat_at` | DATETIME | ya |  |


## activity_logs

| Kolom | Tipe | Wajib | Kunci |
|---|---|---|---|
| `id` | INTEGER | ya | PK |
| `user_id` | INTEGER | tidak | FK ke users.id, SET NULL |
| `actor` | VARCHAR(80) | ya |  |
| `category` | VARCHAR(12) | ya |  |
| `action` | VARCHAR(40) | ya |  |
| `description` | VARCHAR(500) | ya |  |
| `ip_address` | VARCHAR(45) | tidak |  |
| `created_at` | DATETIME | ya |  |

- Indeks: category, created_at
- Indeks: created_at
- Pemeriksaan: `category IN ('login', 'crud', 'import', 'export', 'automation', 'error')`

## automation_logs

| Kolom | Tipe | Wajib | Kunci |
|---|---|---|---|
| `id` | INTEGER | ya | PK |
| `job_id` | INTEGER | ya | FK ke automation_jobs.id, CASCADE |
| `run_key` | VARCHAR(80) | ya | unik |
| `trigger_type` | VARCHAR(10) | ya |  |
| `attempt` | SMALLINT | ya |  |
| `status` | VARCHAR(10) | ya |  |
| `not_before` | DATETIME | ya |  |
| `created_at` | DATETIME | ya |  |
| `started_at` | DATETIME | tidak |  |
| `finished_at` | DATETIME | tidak |  |
| `duration_ms` | INTEGER | tidak |  |
| `summary` | VARCHAR(500) | tidak |  |
| `error` | VARCHAR(1000) | tidak |  |
| `requested_by` | INTEGER | tidak | FK ke users.id, SET NULL |

- Indeks: job_id, created_at
- Indeks: status, not_before
- Pemeriksaan: `status IN ('queued', 'running', 'success', 'failed')`
- Pemeriksaan: `trigger_type IN ('schedule', 'manual', 'retry', 'catchup')`

## lecturers

| Kolom | Tipe | Wajib | Kunci |
|---|---|---|---|
| `id` | INTEGER | ya | PK |
| `user_id` | INTEGER | tidak | unik; FK ke users.id, SET NULL |
| `nidn` | VARCHAR(20) | ya | unik |
| `name` | VARCHAR(120) | ya |  |
| `email` | VARCHAR(120) | tidak | unik |
| `phone` | VARCHAR(20) | tidak |  |
| `program` | VARCHAR(80) | ya |  |
| `status` | VARCHAR(20) | ya |  |
| `created_at` | DATETIME | ya |  |
| `updated_at` | DATETIME | ya |  |

- Indeks: name
- Indeks: status
- Pemeriksaan: `status IN ('aktif', 'nonaktif')`

## students

| Kolom | Tipe | Wajib | Kunci |
|---|---|---|---|
| `id` | INTEGER | ya | PK |
| `user_id` | INTEGER | tidak | unik; FK ke users.id, SET NULL |
| `nim` | VARCHAR(20) | ya | unik |
| `name` | VARCHAR(120) | ya |  |
| `email` | VARCHAR(120) | tidak | unik |
| `phone` | VARCHAR(20) | tidak |  |
| `program` | VARCHAR(80) | ya |  |
| `entry_year` | SMALLINT | ya |  |
| `status` | VARCHAR(20) | ya |  |
| `created_at` | DATETIME | ya |  |
| `updated_at` | DATETIME | ya |  |

- Indeks: entry_year
- Indeks: name
- Indeks: program
- Indeks: status
- Pemeriksaan: `status IN ('aktif', 'cuti', 'lulus', 'nonaktif')`

## system_settings

| Kolom | Tipe | Wajib | Kunci |
|---|---|---|---|
| `key` | VARCHAR(60) | ya | PK |
| `value` | VARCHAR(255) | ya |  |
| `updated_by` | INTEGER | tidak | FK ke users.id, SET NULL |
| `created_at` | DATETIME | ya |  |
| `updated_at` | DATETIME | ya |  |


## user_preferences

| Kolom | Tipe | Wajib | Kunci |
|---|---|---|---|
| `user_id` | INTEGER | ya | PK; FK ke users.id, CASCADE |
| `theme` | VARCHAR(10) | ya |  |
| `motion` | VARCHAR(10) | tidak |  |
| `sound_enabled` | BOOL | ya |  |
| `browser_enabled` | BOOL | ya |  |
| `created_at` | DATETIME | ya |  |
| `updated_at` | DATETIME | ya |  |

- Pemeriksaan: `motion IN ('aktif', 'minimal', 'nonaktif')`
- Pemeriksaan: `theme IN ('sistem', 'terang', 'gelap')`

## classes

| Kolom | Tipe | Wajib | Kunci |
|---|---|---|---|
| `id` | INTEGER | ya | PK |
| `course_id` | INTEGER | ya | FK ke courses.id, RESTRICT |
| `semester_id` | INTEGER | ya | FK ke semesters.id, RESTRICT |
| `lecturer_id` | INTEGER | ya | FK ke lecturers.id, RESTRICT |
| `code` | VARCHAR(10) | ya |  |
| `room` | VARCHAR(40) | tidak |  |
| `schedule` | VARCHAR(60) | tidak |  |
| `capacity` | SMALLINT | ya |  |
| `created_at` | DATETIME | ya |  |
| `updated_at` | DATETIME | ya |  |

- Indeks: lecturer_id
- Indeks: semester_id
- Pemeriksaan: `capacity BETWEEN 1 AND 500`
- Unik gabungan: course_id, semester_id, code

## alerts

| Kolom | Tipe | Wajib | Kunci |
|---|---|---|---|
| `id` | INTEGER | ya | PK |
| `rule` | VARCHAR(40) | ya |  |
| `dedup_key` | VARCHAR(120) | ya |  |
| `open_key` | VARCHAR(120) | tidak | unik |
| `priority` | VARCHAR(20) | ya |  |
| `status` | VARCHAR(20) | ya |  |
| `title` | VARCHAR(160) | ya |  |
| `message` | VARCHAR(500) | ya |  |
| `student_id` | INTEGER | tidak | FK ke students.id, CASCADE |
| `class_id` | INTEGER | tidak | FK ke classes.id, CASCADE |
| `occurrences` | INTEGER | ya |  |
| `last_seen_at` | DATETIME | ya |  |
| `acknowledged_by` | INTEGER | tidak | FK ke users.id, SET NULL |
| `acknowledged_at` | DATETIME | tidak |  |
| `resolved_by` | INTEGER | tidak | FK ke users.id, SET NULL |
| `resolved_at` | DATETIME | tidak |  |
| `resolution_note` | VARCHAR(255) | tidak |  |
| `created_at` | DATETIME | ya |  |
| `updated_at` | DATETIME | ya |  |

- Indeks: class_id
- Indeks: dedup_key
- Indeks: rule
- Indeks: status, priority
- Indeks: student_id
- Pemeriksaan: `priority IN ('critical', 'warning', 'information', 'recovery')`
- Pemeriksaan: `status IN ('active', 'acknowledged', 'resolved')`

## enrollments

| Kolom | Tipe | Wajib | Kunci |
|---|---|---|---|
| `id` | INTEGER | ya | PK |
| `class_id` | INTEGER | ya | FK ke classes.id, RESTRICT |
| `student_id` | INTEGER | ya | FK ke students.id, RESTRICT |
| `created_at` | DATETIME | ya |  |
| `updated_at` | DATETIME | ya |  |

- Indeks: student_id
- Unik gabungan: class_id, student_id

## grade_components

| Kolom | Tipe | Wajib | Kunci |
|---|---|---|---|
| `id` | INTEGER | ya | PK |
| `class_id` | INTEGER | ya | FK ke classes.id, CASCADE |
| `name` | VARCHAR(60) | ya |  |
| `kind` | VARCHAR(10) | ya |  |
| `weight` | NUMERIC(5, 2) | ya |  |
| `position` | SMALLINT | ya |  |
| `created_at` | DATETIME | ya |  |
| `updated_at` | DATETIME | ya |  |

- Pemeriksaan: `kind IN ('tugas', 'uts', 'uas', 'lainnya')`
- Pemeriksaan: `weight > 0 AND weight <= 100`
- Unik gabungan: class_id, name

## imports

| Kolom | Tipe | Wajib | Kunci |
|---|---|---|---|
| `id` | INTEGER | ya | PK |
| `user_id` | INTEGER | tidak | FK ke users.id, SET NULL |
| `kind` | VARCHAR(10) | ya |  |
| `source` | VARCHAR(10) | ya |  |
| `class_id` | INTEGER | tidak | FK ke classes.id, SET NULL |
| `report` | VARCHAR(160) | tidak |  |
| `filename` | VARCHAR(160) | ya |  |
| `status` | VARCHAR(12) | ya |  |
| `total_rows` | INTEGER | ya |  |
| `valid_rows` | INTEGER | ya |  |
| `rows` | JSON | tidak |  |
| `errors` | JSON | tidak |  |
| `created_at` | DATETIME | ya |  |
| `updated_at` | DATETIME | ya |  |

- Indeks: kind
- Pemeriksaan: `kind IN ('mahasiswa', 'nilai', 'presensi')`
- Pemeriksaan: `source IN ('web', 'folder')`
- Pemeriksaan: `status IN ('validated', 'committed', 'rejected')`

## meetings

| Kolom | Tipe | Wajib | Kunci |
|---|---|---|---|
| `id` | INTEGER | ya | PK |
| `class_id` | INTEGER | ya | FK ke classes.id, RESTRICT |
| `number` | SMALLINT | ya |  |
| `date` | DATE | ya |  |
| `topic` | VARCHAR(160) | tidak |  |
| `description` | VARCHAR(1000) | tidak |  |
| `status` | VARCHAR(20) | ya |  |
| `created_at` | DATETIME | ya |  |
| `updated_at` | DATETIME | ya |  |

- Indeks: date
- Pemeriksaan: `number BETWEEN 1 AND 32`
- Pemeriksaan: `status IN ('terjadwal', 'berlangsung', 'batal')`
- Unik gabungan: class_id, number

## assignments

| Kolom | Tipe | Wajib | Kunci |
|---|---|---|---|
| `id` | INTEGER | ya | PK |
| `meeting_id` | INTEGER | ya | FK ke meetings.id, RESTRICT |
| `component_id` | INTEGER | tidak | FK ke grade_components.id, RESTRICT |
| `title` | VARCHAR(160) | ya |  |
| `description` | TEXT | tidak |  |
| `kind` | VARCHAR(12) | ya |  |
| `weight` | NUMERIC(5, 2) | ya |  |
| `due_at` | DATETIME | ya |  |
| `allow_late` | BOOL | ya |  |
| `status` | VARCHAR(10) | ya |  |
| `published_at` | DATETIME | tidak |  |
| `created_by` | INTEGER | tidak | FK ke users.id, SET NULL |
| `created_at` | DATETIME | ya |  |
| `updated_at` | DATETIME | ya |  |

- Indeks: component_id
- Indeks: meeting_id
- Indeks: status, due_at
- Pemeriksaan: `(component_id IS NULL AND weight = 0) OR (component_id IS NOT NULL AND weight > 0)`
- Pemeriksaan: `kind IN ('tugas', 'kuis', 'praktikum', 'proyek', 'presentasi')`
- Pemeriksaan: `status IN ('draf', 'aktif', 'ditutup')`
- Pemeriksaan: `weight BETWEEN 0 AND 100`

## attendance

| Kolom | Tipe | Wajib | Kunci |
|---|---|---|---|
| `id` | INTEGER | ya | PK |
| `meeting_id` | INTEGER | ya | FK ke meetings.id, RESTRICT |
| `enrollment_id` | INTEGER | ya | FK ke enrollments.id, RESTRICT |
| `status` | VARCHAR(10) | ya |  |
| `note` | VARCHAR(160) | tidak |  |
| `arrived_at` | TIME | tidak |  |
| `recorded_by` | INTEGER | tidak | FK ke users.id, SET NULL |
| `created_at` | DATETIME | ya |  |
| `updated_at` | DATETIME | ya |  |

- Indeks: enrollment_id
- Pemeriksaan: `status IN ('hadir', 'izin', 'sakit', 'alpa')`
- Unik gabungan: meeting_id, enrollment_id

## component_scores

| Kolom | Tipe | Wajib | Kunci |
|---|---|---|---|
| `id` | INTEGER | ya | PK |
| `component_id` | INTEGER | ya | FK ke grade_components.id, RESTRICT |
| `enrollment_id` | INTEGER | ya | FK ke enrollments.id, RESTRICT |
| `score` | NUMERIC(5, 2) | ya |  |
| `updated_by` | INTEGER | tidak | FK ke users.id, SET NULL |
| `created_at` | DATETIME | ya |  |
| `updated_at` | DATETIME | ya |  |

- Indeks: enrollment_id
- Pemeriksaan: `score BETWEEN 0 AND 100`
- Unik gabungan: component_id, enrollment_id

## grade_history

| Kolom | Tipe | Wajib | Kunci |
|---|---|---|---|
| `id` | INTEGER | ya | PK |
| `enrollment_id` | INTEGER | ya | FK ke enrollments.id, RESTRICT |
| `item` | VARCHAR(170) | ya |  |
| `old_score` | NUMERIC(5, 2) | tidak |  |
| `new_score` | NUMERIC(5, 2) | tidak |  |
| `source` | VARCHAR(10) | ya |  |
| `changed_by` | INTEGER | tidak | FK ke users.id, SET NULL |
| `created_at` | DATETIME | ya |  |

- Indeks: enrollment_id, id
- Pemeriksaan: `source IN ('manual', 'tugas', 'berkas', 'komposisi')`

## grades

| Kolom | Tipe | Wajib | Kunci |
|---|---|---|---|
| `id` | INTEGER | ya | PK |
| `enrollment_id` | INTEGER | ya | unik; FK ke enrollments.id, RESTRICT |
| `final_score` | NUMERIC(5, 2) | tidak |  |
| `letter` | VARCHAR(3) | tidak |  |
| `is_passed` | BOOL | tidak |  |
| `updated_by` | INTEGER | tidak | FK ke users.id, SET NULL |
| `created_at` | DATETIME | ya |  |
| `updated_at` | DATETIME | ya |  |

- Indeks: letter
- Pemeriksaan: `final_score BETWEEN 0 AND 100`

## notifications

| Kolom | Tipe | Wajib | Kunci |
|---|---|---|---|
| `id` | INTEGER | ya | PK |
| `alert_id` | INTEGER | tidak | FK ke alerts.id, CASCADE |
| `user_id` | INTEGER | tidak | FK ke users.id, CASCADE |
| `channel` | VARCHAR(10) | ya |  |
| `recipient` | VARCHAR(120) | tidak |  |
| `priority` | VARCHAR(20) | ya |  |
| `title` | VARCHAR(160) | ya |  |
| `body` | VARCHAR(1000) | ya |  |
| `link` | VARCHAR(160) | tidak |  |
| `category` | VARCHAR(12) | ya |  |
| `source` | VARCHAR(120) | tidak |  |
| `dedup_key` | VARCHAR(120) | tidak | unik |
| `status` | VARCHAR(10) | ya |  |
| `attempts` | SMALLINT | ya |  |
| `next_attempt_at` | DATETIME | tidak |  |
| `claimed_until` | DATETIME | tidak |  |
| `sent_at` | DATETIME | tidak |  |
| `read_at` | DATETIME | tidak |  |
| `last_error` | VARCHAR(255) | tidak |  |
| `created_at` | DATETIME | ya |  |
| `updated_at` | DATETIME | ya |  |

- Indeks: alert_id
- Indeks: channel, status, next_attempt_at
- Indeks: user_id, channel, read_at
- Pemeriksaan: `category IN ('kehadiran', 'nilai', 'tugas', 'sistem')`
- Pemeriksaan: `channel IN ('in_app', 'email')`
- Pemeriksaan: `status IN ('pending', 'sent', 'failed', 'retrying')`

## notification_logs

| Kolom | Tipe | Wajib | Kunci |
|---|---|---|---|
| `id` | INTEGER | ya | PK |
| `notification_id` | INTEGER | ya | FK ke notifications.id, CASCADE |
| `attempt` | SMALLINT | ya |  |
| `status` | VARCHAR(10) | ya |  |
| `error` | VARCHAR(255) | tidak |  |
| `created_at` | DATETIME | ya |  |

- Indeks: notification_id

## submissions

| Kolom | Tipe | Wajib | Kunci |
|---|---|---|---|
| `id` | INTEGER | ya | PK |
| `assignment_id` | INTEGER | ya | FK ke assignments.id, RESTRICT |
| `enrollment_id` | INTEGER | ya | FK ke enrollments.id, RESTRICT |
| `answer` | TEXT | tidak |  |
| `link` | VARCHAR(500) | tidak |  |
| `file_path` | VARCHAR(160) | tidak |  |
| `file_name` | VARCHAR(160) | tidak |  |
| `submitted_at` | DATETIME | tidak |  |
| `score` | NUMERIC(5, 2) | tidak |  |
| `feedback` | VARCHAR(1000) | tidak |  |
| `graded_by` | INTEGER | tidak | FK ke users.id, SET NULL |
| `graded_at` | DATETIME | tidak |  |
| `created_at` | DATETIME | ya |  |
| `updated_at` | DATETIME | ya |  |

- Indeks: enrollment_id
- Pemeriksaan: `score IS NULL OR score BETWEEN 0 AND 100`
- Unik gabungan: assignment_id, enrollment_id

