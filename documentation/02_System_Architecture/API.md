# API Documentation

Berkas ini dibuat oleh `scripts/generate_docs.py`. Ubah kodenya, lalu jalankan ulang skrip.

Total 99 endpoint. Basis alamat `/api`.

## Aturan umum

1. Autentikasi memakai cookie sesi. Semua endpoint memerlukan login, kecuali `POST /api/auth/login`.
2. POST, PUT, dan DELETE memerlukan header `X-CSRFToken`. Nilainya ada di tag `<meta name="csrf-token">`.
3. Respons sukses: `{"data": ..., "meta": {"page", "per_page", "total", "pages"}}`. `meta` hanya ada pada daftar.
4. Respons gagal: `{"error": {"code": "validation_error", "message": "...", "fields": {"nim": "Wajib diisi."}}}`.

| Status | Arti |
|---|---|
| 200, 201, 202 | Berhasil, dibuat, masuk antrean |
| 400 | Aturan proses dilanggar atau token CSRF salah |
| 401 | Belum login |
| 403 | Peran tidak memiliki izin |
| 404 | Data tidak ada atau di luar cakupan pengguna |
| 409 | Bentrok dengan data lain |
| 413 | Berkas melebihi 10 MB |
| 422 | Validasi gagal. Rincian di `fields` |
| 500 | Kesalahan server |

## /api/alerts

### GET /api/alerts

Daftar dan riwayat alert sesuai cakupan peran.

Izin: `alerts.read`, admin, dosen, mahasiswa. Status sukses: 200.

Query:

| Nama | Tipe |
|---|---|
| `page` | integer 1.., opsional |
| `per_page` | integer 1..100, opsional |
| `sort` | string maks 40, opsional |
| `q` | string maks 80, opsional |
| `status` | active \| acknowledged \| resolved, opsional |
| `priority` | critical \| warning \| information \| recovery, opsional |
| `open` | boolean, opsional |

### GET /api/alerts/<int:alert_id>

Detail alert.

Izin: `alerts.read`, admin, dosen, mahasiswa. Status sukses: 200.

### POST /api/alerts/<int:alert_id>/acknowledge

Menandai alert sudah diketahui.

Izin: `alerts.manage`, admin, dosen. Status sukses: 200.

### POST /api/alerts/<int:alert_id>/resolve

Menyelesaikan alert.

Izin: `alerts.manage`, admin, dosen. Status sukses: 200.

Isi JSON:

| Nama | Tipe |
|---|---|
| `note` | string maks 255, opsional |

## /api/assignments

### GET /api/assignments

Daftar tugas sesuai cakupan peran.

Izin: `assignments.read`, admin, dosen, mahasiswa. Status sukses: 200.

Query:

| Nama | Tipe |
|---|---|
| `page` | integer 1.., opsional |
| `per_page` | integer 1..100, opsional |
| `sort` | string maks 40, opsional |
| `q` | string maks 80, opsional |
| `class_id` | integer, opsional |
| `meeting_id` | integer, opsional |
| `status` | draf \| aktif \| ditutup, opsional |
| `todo` | boolean, opsional |
| `active` | boolean, opsional |

### POST /api/assignments

Membuat tugas pada satu pertemuan.

Izin: `assignments.write`, admin, dosen. Status sukses: 201.

Isi JSON:

| Nama | Tipe |
|---|---|
| `meeting_id` | integer, wajib |
| `title` | string maks 160, wajib |
| `description` | string maks 5000, opsional |
| `kind` | tugas \| kuis \| praktikum \| proyek \| presentasi, wajib |
| `component_id` | integer, opsional |
| `weight` | decimal 0..100, opsional |
| `due_at` | datetime YYYY-MM-DDTHH:MM, wajib |
| `allow_late` | boolean, opsional |
| `status` | draf \| aktif \| ditutup, wajib |

### GET /api/assignments/<int:assignment_id>

Detail tugas. Mahasiswa juga menerima pengumpulannya sendiri.

Izin: `assignments.read`, admin, dosen, mahasiswa. Status sukses: 200.

### PUT /api/assignments/<int:assignment_id>

Mengubah tugas.

Izin: `assignments.write`, admin, dosen. Status sukses: 200.

Isi JSON:

| Nama | Tipe |
|---|---|
| `meeting_id` | integer, wajib |
| `title` | string maks 160, wajib |
| `description` | string maks 5000, opsional |
| `kind` | tugas \| kuis \| praktikum \| proyek \| presentasi, wajib |
| `component_id` | integer, opsional |
| `weight` | decimal 0..100, opsional |
| `due_at` | datetime YYYY-MM-DDTHH:MM, wajib |
| `allow_late` | boolean, opsional |
| `status` | draf \| aktif \| ditutup, wajib |

### DELETE /api/assignments/<int:assignment_id>

Menghapus tugas tanpa pengumpulan.

Izin: `assignments.write`, admin, dosen. Status sukses: 200.

### PUT /api/assignments/<int:assignment_id>/scores

Memberi nilai dan feedback, lalu menghitung ulang nilai akhir.

Izin: `assignments.write`, admin, dosen. Status sukses: 200.

Isi JSON:

| Nama | Tipe |
|---|---|
| `items` | array of {enrollment_id: integer, wajib, score: decimal 0..100, opsional, feedback: string maks 1000, opsional}, wajib |

### POST /api/assignments/<int:assignment_id>/submission

Mengumpulkan atau mengganti jawaban (multipart, field answer, link, file).

Izin: `submissions.write`, mahasiswa. Status sukses: 201.

### GET /api/assignments/<int:assignment_id>/submissions

Pengumpulan seluruh peserta untuk satu tugas.

Izin: `assignments.write`, admin, dosen. Status sukses: 200.

## /api/attendance

### GET /api/attendance

Rekap kehadiran sesuai cakupan peran.

Izin: `attendance.read`, admin, dosen, mahasiswa. Status sukses: 200.

Query:

| Nama | Tipe |
|---|---|
| `class_id` | integer, opsional |
| `risk_only` | boolean, opsional |

### GET /api/attendance/classes/<int:class_id>/meetings

Daftar pertemuan satu kelas.

Izin: `attendance.read`, admin, dosen, mahasiswa. Status sukses: 200.

### POST /api/attendance/classes/<int:class_id>/meetings

Menambah pertemuan.

Izin: `attendance.write`, admin, dosen. Status sukses: 201.

Isi JSON:

| Nama | Tipe |
|---|---|
| `number` | integer 1..32, wajib |
| `date` | date YYYY-MM-DD, wajib |
| `topic` | string maks 160, opsional |
| `description` | string maks 1000, opsional |
| `status` | terjadwal \| berlangsung \| batal, opsional |

### PUT /api/attendance/meetings/<int:meeting_id>

Mengubah pertemuan.

Izin: `attendance.write`, admin, dosen. Status sukses: 200.

Isi JSON:

| Nama | Tipe |
|---|---|
| `number` | integer 1..32, wajib |
| `date` | date YYYY-MM-DD, wajib |
| `topic` | string maks 160, opsional |
| `description` | string maks 1000, opsional |
| `status` | terjadwal \| berlangsung \| batal, opsional |

### DELETE /api/attendance/meetings/<int:meeting_id>

Menghapus pertemuan tanpa presensi.

Izin: `attendance.write`, admin, dosen. Status sukses: 200.

### GET /api/attendance/meetings/<int:meeting_id>

Daftar hadir satu pertemuan beserta identitas peserta.

Izin: `attendance.write`, admin, dosen. Status sukses: 200.

### GET /api/attendance/meetings/<int:meeting_id>/export

Mengunduh daftar hadir satu pertemuan.

Izin: `attendance.write`, admin, dosen. Status sukses: 200.

Query:

| Nama | Tipe |
|---|---|
| `format` | pdf \| xlsx, wajib |

### PUT /api/attendance/meetings/<int:meeting_id>/records

Menyimpan presensi dan memeriksa batas kehadiran.

Izin: `attendance.write`, admin, dosen. Status sukses: 200.

Isi JSON:

| Nama | Tipe |
|---|---|
| `items` | array of {enrollment_id: integer, wajib, status: hadir \| izin \| sakit \| alpa, wajib, note: string maks 160, opsional, arrived_at: time HH:MM, opsional}, wajib |

## /api/auth

### POST /api/auth/login

Masuk dan memulai sesi.

Izin: Publik. Status sukses: 200.

Isi JSON:

| Nama | Tipe |
|---|---|
| `username` | string maks 50, wajib |
| `password` | string maks 200, wajib |

### POST /api/auth/logout

Mengakhiri sesi.

Izin: semua peran. Status sukses: 200.

### GET /api/auth/me

Profil dan izin pengguna saat ini.

Izin: semua peran. Status sukses: 200.

### PUT /api/auth/password

Mengganti kata sandi sendiri.

Izin: semua peran. Status sukses: 200.

Isi JSON:

| Nama | Tipe |
|---|---|
| `current_password` | string maks 200, wajib |
| `new_password` | string maks 200, wajib |

## /api/automation

### GET /api/automation

Status worker dan daftar job.

Izin: `automation.manage`, admin. Status sukses: 200.

### GET /api/automation/files

Riwayat berkas nilai dan presensi.

Izin: `automation.manage`, admin. Status sukses: 200.

Query:

| Nama | Tipe |
|---|---|
| `page` | integer 1.., opsional |
| `per_page` | integer 1..100, opsional |
| `sort` | string maks 40, opsional |
| `q` | string maks 80, opsional |

### POST /api/automation/files

Menaruh berkas nilai atau presensi di folder masuk untuk diproses worker (multipart, field file).

Izin: `automation.manage`, admin. Status sukses: 202.

### PUT /api/automation/jobs/<int:job_id>

Mengubah jadwal dan kebijakan retry.

Izin: `automation.manage`, admin. Status sukses: 200.

Isi JSON:

| Nama | Tipe |
|---|---|
| `is_enabled` | boolean, wajib |
| `run_time` | string maks 255, opsional |
| `interval_minutes` | integer 1..1440, opsional |
| `max_retries` | integer 0..10, wajib |
| `retry_delay_seconds` | integer 5..3600, wajib |

### POST /api/automation/jobs/<int:job_id>/run

Meminta worker menjalankan job sekarang.

Izin: `automation.manage`, admin. Status sukses: 202.

### GET /api/automation/runs

Riwayat eksekusi.

Izin: `automation.manage`, admin. Status sukses: 200.

Query:

| Nama | Tipe |
|---|---|
| `page` | integer 1.., opsional |
| `per_page` | integer 1..100, opsional |
| `sort` | string maks 40, opsional |
| `q` | string maks 80, opsional |
| `job_id` | integer, opsional |
| `status` | queued \| running \| success \| failed, opsional |

## /api/classes

### GET /api/classes

Daftar kelas sesuai cakupan peran.

Izin: `classes.read`, admin, dosen, mahasiswa. Status sukses: 200.

Query:

| Nama | Tipe |
|---|---|
| `page` | integer 1.., opsional |
| `per_page` | integer 1..100, opsional |
| `sort` | string maks 40, opsional |
| `q` | string maks 80, opsional |
| `semester_id` | integer, opsional |
| `active` | boolean, opsional |

### POST /api/classes

Menambah kelas.

Izin: `classes.write`, admin. Status sukses: 201.

Isi JSON:

| Nama | Tipe |
|---|---|
| `course_id` | integer, wajib |
| `semester_id` | integer, wajib |
| `lecturer_id` | integer, wajib |
| `code` | string maks 10, wajib |
| `room` | string maks 40, opsional |
| `schedule` | string maks 60, opsional |
| `capacity` | integer 1..500, opsional |

### GET /api/classes/<int:class_id>

Detail kelas.

Izin: `classes.read`, admin, dosen, mahasiswa. Status sukses: 200.

### PUT /api/classes/<int:class_id>

Mengubah kelas.

Izin: `classes.write`, admin. Status sukses: 200.

Isi JSON:

| Nama | Tipe |
|---|---|
| `course_id` | integer, wajib |
| `semester_id` | integer, wajib |
| `lecturer_id` | integer, wajib |
| `code` | string maks 10, wajib |
| `room` | string maks 40, opsional |
| `schedule` | string maks 60, opsional |
| `capacity` | integer 1..500, opsional |

### DELETE /api/classes/<int:class_id>

Menghapus kelas kosong.

Izin: `classes.write`, admin. Status sukses: 200.

## /api/courses

### GET /api/courses

Daftar mata kuliah.

Izin: `courses.read`, admin, dosen, mahasiswa. Status sukses: 200.

Query:

| Nama | Tipe |
|---|---|
| `page` | integer 1.., opsional |
| `per_page` | integer 1..100, opsional |
| `sort` | string maks 40, opsional |
| `q` | string maks 80, opsional |
| `is_active` | boolean, opsional |

### POST /api/courses

Menambah mata kuliah.

Izin: `courses.write`, admin. Status sukses: 201.

Isi JSON:

| Nama | Tipe |
|---|---|
| `code` | string maks 20, wajib |
| `name` | string maks 120, wajib |
| `credits` | integer 1..6, wajib |
| `is_active` | boolean, opsional |

### PUT /api/courses/<int:course_id>

Mengubah mata kuliah.

Izin: `courses.write`, admin. Status sukses: 200.

Isi JSON:

| Nama | Tipe |
|---|---|
| `code` | string maks 20, wajib |
| `name` | string maks 120, wajib |
| `credits` | integer 1..6, wajib |
| `is_active` | boolean, opsional |

### DELETE /api/courses/<int:course_id>

Menghapus mata kuliah yang belum punya kelas.

Izin: `courses.write`, admin. Status sukses: 200.

## /api/dashboard

### GET /api/dashboard

Ringkasan data aktual sesuai peran.

Izin: `dashboard.read`, admin, dosen, mahasiswa. Status sukses: 200.

## /api/enrollments

### GET /api/enrollments

Daftar pendaftaran sesuai cakupan peran.

Izin: `enrollments.read`, admin, dosen, mahasiswa. Status sukses: 200.

Query:

| Nama | Tipe |
|---|---|
| `page` | integer 1.., opsional |
| `per_page` | integer 1..100, opsional |
| `sort` | string maks 40, opsional |
| `q` | string maks 80, opsional |
| `class_id` | integer, opsional |

### POST /api/enrollments

Mendaftarkan mahasiswa ke kelas.

Izin: `enrollments.write`, admin. Status sukses: 201.

Isi JSON:

| Nama | Tipe |
|---|---|
| `class_id` | integer, wajib |
| `items` | array of {student_id: integer, wajib}, wajib |

### DELETE /api/enrollments/<int:enrollment_id>

Mengeluarkan peserta yang belum punya nilai dan presensi.

Izin: `enrollments.write`, admin. Status sukses: 200.

### GET /api/enrollments/candidates

Mahasiswa aktif yang belum mengambil mata kuliah kelas ini.

Izin: `enrollments.write`, admin. Status sukses: 200.

Query:

| Nama | Tipe |
|---|---|
| `page` | integer 1.., opsional |
| `per_page` | integer 1..100, opsional |
| `sort` | string maks 40, opsional |
| `q` | string maks 80, opsional |
| `class_id` | integer, wajib |

## /api/grades

### GET /api/grades

Rekap nilai dan komposisinya sesuai cakupan peran.

Izin: `grades.read`, admin, dosen, mahasiswa. Status sukses: 200.

Query:

| Nama | Tipe |
|---|---|
| `class_id` | integer, opsional |
| `active` | boolean, opsional |

### PUT /api/grades/classes/<int:class_id>

Menyimpan nilai satu kelas dan menghitung nilai akhir.

Izin: `grades.write`, admin, dosen. Status sukses: 200.

Isi JSON:

| Nama | Tipe |
|---|---|
| `items` | array of {enrollment_id: integer, wajib, scores: array of {component_id: integer, wajib, score: decimal 0..100, opsional}, wajib}, wajib |

### GET /api/grades/classes/<int:class_id>/components

Komposisi nilai satu kelas.

Izin: `grades.read`, admin, dosen, mahasiswa. Status sukses: 200.

### PUT /api/grades/classes/<int:class_id>/components

Mengganti komposisi nilai. Total bobot harus 100%.

Izin: `grades.write`, admin, dosen. Status sukses: 200.

Isi JSON:

| Nama | Tipe |
|---|---|
| `items` | array of {id: integer, opsional, name: string maks 60, wajib, kind: tugas \| uts \| uas \| lainnya, wajib, weight: decimal 0.01..100, wajib}, wajib |

### GET /api/grades/enrollments/<int:enrollment_id>/history

Riwayat perubahan nilai satu peserta.

Izin: `grades.read`, admin, dosen, mahasiswa. Status sukses: 200.

## /api/imports

### POST /api/imports/<any(nilai,presensi):kind>/<int:class_id>

Memeriksa berkas nilai atau presensi satu kelas tanpa menyimpan (multipart, field file).

Izin: `grades.write`, admin, dosen. Status sukses: 201.

### POST /api/imports/<int:import_id>/commit

Menyimpan baris valid, menghitung ulang, dan membuat laporan.

Izin: `grades.write`, admin, dosen. Status sukses: 200.

### GET /api/imports/<int:import_id>/report

Mengunduh laporan hasil pemrosesan berkas.

Izin: `reports.read`, admin, dosen. Status sukses: 200.

Query:

| Nama | Tipe |
|---|---|
| `format` | pdf \| xlsx, wajib |

### GET /api/imports/template/<any(nilai,presensi):kind>/<int:class_id>

Berkas isian nilai atau presensi berisi peserta kelas.

Izin: `grades.write`, admin, dosen. Status sukses: 200.

## /api/lecturers

### GET /api/lecturers

Daftar dosen.

Izin: `lecturers.read`, admin, dosen. Status sukses: 200.

Query:

| Nama | Tipe |
|---|---|
| `page` | integer 1.., opsional |
| `per_page` | integer 1..100, opsional |
| `sort` | string maks 40, opsional |
| `q` | string maks 80, opsional |
| `status` | aktif \| nonaktif, opsional |

### POST /api/lecturers

Menambah dosen.

Izin: `lecturers.write`, admin. Status sukses: 201.

Isi JSON:

| Nama | Tipe |
|---|---|
| `nidn` | string maks 20, wajib |
| `name` | string maks 120, wajib |
| `email` | email, opsional |
| `phone` | string maks 20, opsional |
| `program` | string maks 80, wajib |
| `status` | aktif \| nonaktif, opsional |

### GET /api/lecturers/<int:lecturer_id>

Detail dosen beserta kelas yang diampu.

Izin: `lecturers.read`, admin, dosen. Status sukses: 200.

### PUT /api/lecturers/<int:lecturer_id>

Mengubah dosen.

Izin: `lecturers.write`, admin. Status sukses: 200.

Isi JSON:

| Nama | Tipe |
|---|---|
| `nidn` | string maks 20, wajib |
| `name` | string maks 120, wajib |
| `email` | email, opsional |
| `phone` | string maks 20, opsional |
| `program` | string maks 80, wajib |
| `status` | aktif \| nonaktif, opsional |

### DELETE /api/lecturers/<int:lecturer_id>

Menghapus dosen yang tidak mengampu kelas.

Izin: `lecturers.write`, admin. Status sukses: 200.

### POST /api/lecturers/<int:lecturer_id>/account

Membuat akun login dosen.

Izin: `users.manage`, admin. Status sukses: 201.

## /api/logs

### GET /api/logs

Log aktivitas.

Izin: `logs.read`, admin. Status sukses: 200.

Query:

| Nama | Tipe |
|---|---|
| `page` | integer 1.., opsional |
| `per_page` | integer 1..100, opsional |
| `sort` | string maks 40, opsional |
| `q` | string maks 80, opsional |
| `category` | login \| crud \| import \| export \| automation \| error, opsional |
| `date` | date YYYY-MM-DD, opsional |

## /api/notifications

### GET /api/notifications

Notifikasi milik pengguna saat ini, terbaru lebih dulu.

Izin: `notifications.read`, admin, dosen, mahasiswa. Status sukses: 200.

Query:

| Nama | Tipe |
|---|---|
| `page` | integer 1.., opsional |
| `per_page` | integer 1..100, opsional |
| `sort` | string maks 40, opsional |
| `q` | string maks 80, opsional |
| `unread` | boolean, opsional |
| `category` | kehadiran \| nilai \| tugas \| sistem, opsional |
| `priority` | critical \| warning \| information \| recovery, opsional |

### PUT /api/notifications/<int:notification_id>

Menandai satu notifikasi sudah atau belum dibaca.

Izin: `notifications.read`, admin, dosen, mahasiswa. Status sukses: 200.

Isi JSON:

| Nama | Tipe |
|---|---|
| `read` | boolean, wajib |

### DELETE /api/notifications/<int:notification_id>

Menghapus satu notifikasi.

Izin: `notifications.read`, admin, dosen, mahasiswa. Status sukses: 200.

### POST /api/notifications/bulk

Membaca atau menghapus beberapa atau semua notifikasi sendiri.

Izin: `notifications.read`, admin, dosen, mahasiswa. Status sukses: 200.

Isi JSON:

| Nama | Tipe |
|---|---|
| `action` | read \| unread \| delete, wajib |
| `all` | boolean, opsional |
| `items` | array of {id: integer, wajib}, opsional |

### GET /api/notifications/deliveries

Riwayat pengiriman email.

Izin: `notifications.manage`, admin. Status sukses: 200.

Query:

| Nama | Tipe |
|---|---|
| `page` | integer 1.., opsional |
| `per_page` | integer 1..100, opsional |
| `sort` | string maks 40, opsional |
| `q` | string maks 80, opsional |
| `status` | pending \| sent \| failed \| retrying, opsional |

### GET /api/notifications/deliveries/<int:notification_id>

Percobaan pengiriman satu email.

Izin: `notifications.manage`, admin. Status sukses: 200.

### POST /api/notifications/deliveries/<int:notification_id>/retry

Memasukkan email gagal ke antrean lagi.

Izin: `notifications.manage`, admin. Status sukses: 200.

### GET /api/notifications/poll

Notifikasi baru sejak id tertentu untuk alarm browser.

Izin: `notifications.read`, admin, dosen, mahasiswa. Status sukses: 200.

Query:

| Nama | Tipe |
|---|---|
| `after` | integer 0.., opsional |

## /api/photos

### GET /api/photos/<int:user_id>

Foto profil sesuai cakupan peran.

Izin: `photos.read`, admin, dosen, mahasiswa. Status sukses: 200.

## /api/preferences

### PUT /api/preferences

Menyimpan tema, animasi, dan suara.

Izin: `profile.manage`, admin, dosen, mahasiswa. Status sukses: 200.

Isi JSON:

| Nama | Tipe |
|---|---|
| `theme` | sistem \| terang \| gelap, opsional |
| `motion` | aktif \| minimal \| nonaktif, opsional |
| `sound` | boolean, opsional |
| `browser` | boolean, opsional |

## /api/profile

### PUT /api/profile/photo

Mengunggah foto profil JPG atau PNG (multipart, field file).

Izin: `profile.manage`, admin, dosen, mahasiswa. Status sukses: 200.

### DELETE /api/profile/photo

Menghapus foto profil.

Izin: `profile.manage`, admin, dosen, mahasiswa. Status sukses: 200.

## /api/reports

### GET /api/reports/<any(mahasiswa,dosen,nilai,presensi,alert,otomatisasi):kind>

Mengunduh laporan. Dosen hanya nilai dan presensi.

Izin: `reports.read`, admin, dosen. Status sukses: 200.

Query:

| Nama | Tipe |
|---|---|
| `format` | pdf \| xlsx, wajib |
| `class_id` | integer, opsional |

### GET /api/reports/daily

Daftar laporan harian buatan worker.

Izin: `reports.all`, admin. Status sukses: 200.

### GET /api/reports/daily/<name>

Mengunduh laporan harian.

Izin: `reports.all`, admin. Status sukses: 200.

## /api/semesters

### GET /api/semesters

Daftar semester.

Izin: `classes.read`, admin, dosen, mahasiswa. Status sukses: 200.

Query:

| Nama | Tipe |
|---|---|
| `page` | integer 1.., opsional |
| `per_page` | integer 1..100, opsional |
| `sort` | string maks 40, opsional |
| `q` | string maks 80, opsional |

### POST /api/semesters

Menambah semester.

Izin: `classes.write`, admin. Status sukses: 201.

Isi JSON:

| Nama | Tipe |
|---|---|
| `code` | string maks 10, wajib |
| `name` | string maks 60, wajib |
| `start_date` | date YYYY-MM-DD, wajib |
| `end_date` | date YYYY-MM-DD, wajib |
| `is_active` | boolean, opsional |

### PUT /api/semesters/<int:semester_id>

Mengubah semester.

Izin: `classes.write`, admin. Status sukses: 200.

Isi JSON:

| Nama | Tipe |
|---|---|
| `code` | string maks 10, wajib |
| `name` | string maks 60, wajib |
| `start_date` | date YYYY-MM-DD, wajib |
| `end_date` | date YYYY-MM-DD, wajib |
| `is_active` | boolean, opsional |

### DELETE /api/semesters/<int:semester_id>

Menghapus semester kosong yang tidak aktif.

Izin: `classes.write`, admin. Status sukses: 200.

## /api/settings

### GET /api/settings

Semua pengaturan dan kategori nilai.

Izin: `settings.manage`, admin. Status sukses: 200.

### PUT /api/settings

Mengubah pengaturan. Bobot nilai hanya berlaku untuk kelas yang dibuat sesudahnya.

Izin: `settings.manage`, admin. Status sukses: 200.

Isi JSON:

| Nama | Tipe |
|---|---|
| `items` | array of {key: string maks 60, wajib, value: string maks 255, opsional}, wajib |

### PUT /api/settings/grade-scales

Mengganti kategori nilai dan menghitung ulang semester aktif.

Izin: `settings.manage`, admin. Status sukses: 200.

Isi JSON:

| Nama | Tipe |
|---|---|
| `items` | array of {letter: string maks 3, wajib, min_score: decimal 0..100, wajib, is_passing: boolean, wajib}, wajib |

## /api/students

### GET /api/students

Daftar mahasiswa.

Izin: `students.read`, admin, dosen, mahasiswa. Status sukses: 200.

Query:

| Nama | Tipe |
|---|---|
| `page` | integer 1.., opsional |
| `per_page` | integer 1..100, opsional |
| `sort` | string maks 40, opsional |
| `q` | string maks 80, opsional |
| `status` | aktif \| cuti \| lulus \| nonaktif, opsional |
| `program` | string maks 80, opsional |
| `entry_year` | integer 1980..2100, opsional |

### POST /api/students

Menambah mahasiswa.

Izin: `students.write`, admin. Status sukses: 201.

Isi JSON:

| Nama | Tipe |
|---|---|
| `nim` | string maks 20, wajib |
| `name` | string maks 120, wajib |
| `email` | email, opsional |
| `phone` | string maks 20, opsional |
| `program` | string maks 80, wajib |
| `entry_year` | integer 1980..2100, wajib |
| `status` | aktif \| cuti \| lulus \| nonaktif, opsional |

### GET /api/students/<int:student_id>

Detail mahasiswa beserta kelas, nilai, dan kehadiran.

Izin: `students.read`, admin, dosen, mahasiswa. Status sukses: 200.

### PUT /api/students/<int:student_id>

Mengubah mahasiswa.

Izin: `students.write`, admin. Status sukses: 200.

Isi JSON:

| Nama | Tipe |
|---|---|
| `nim` | string maks 20, wajib |
| `name` | string maks 120, wajib |
| `email` | email, opsional |
| `phone` | string maks 20, opsional |
| `program` | string maks 80, wajib |
| `entry_year` | integer 1980..2100, wajib |
| `status` | aktif \| cuti \| lulus \| nonaktif, opsional |

### DELETE /api/students/<int:student_id>

Menghapus mahasiswa yang belum punya riwayat kelas.

Izin: `students.write`, admin. Status sukses: 200.

### POST /api/students/<int:student_id>/account

Membuat akun login mahasiswa.

Izin: `users.manage`, admin. Status sukses: 201.

### GET /api/students/export

Export mahasiswa ke Excel.

Izin: `students.export`, admin. Status sukses: 200.

### POST /api/students/import

Memeriksa berkas import tanpa menyimpan mahasiswa (multipart, field file).

Izin: `students.import`, admin. Status sukses: 201.

### POST /api/students/import/<int:import_id>/commit

Menyimpan baris valid dari import yang sudah diperiksa.

Izin: `students.import`, admin. Status sukses: 200.

### GET /api/students/import/template

Template Excel untuk import.

Izin: `students.import`, admin. Status sukses: 200.

### GET /api/students/programs

Daftar program studi untuk filter.

Izin: `students.read`, admin, dosen, mahasiswa. Status sukses: 200.

## /api/submissions

### GET /api/submissions/<int:submission_id>/file

Mengunduh berkas pengumpulan.

Izin: `assignments.read`, admin, dosen, mahasiswa. Status sukses: 200.

## /api/users

### GET /api/users

Daftar pengguna.

Izin: `users.manage`, admin. Status sukses: 200.

Query:

| Nama | Tipe |
|---|---|
| `page` | integer 1.., opsional |
| `per_page` | integer 1..100, opsional |
| `sort` | string maks 40, opsional |
| `q` | string maks 80, opsional |
| `role` | admin \| dosen \| mahasiswa, opsional |

### POST /api/users

Membuat akun administrator dengan kata sandi sementara.

Izin: `users.manage`, admin. Status sukses: 201.

Isi JSON:

| Nama | Tipe |
|---|---|
| `full_name` | string maks 120, wajib |
| `email` | email, opsional |
| `username` | string maks 50, wajib |

### PUT /api/users/<int:user_id>

Mengubah pengguna.

Izin: `users.manage`, admin. Status sukses: 200.

Isi JSON:

| Nama | Tipe |
|---|---|
| `full_name` | string maks 120, wajib |
| `email` | email, opsional |
| `role` | admin \| dosen \| mahasiswa, wajib |
| `is_enabled` | boolean, wajib |

### DELETE /api/users/<int:user_id>

Menghapus pengguna.

Izin: `users.manage`, admin. Status sukses: 200.

### POST /api/users/<int:user_id>/reset-password

Membuat kata sandi sementara baru.

Izin: `users.manage`, admin. Status sukses: 200.

## Contoh respons

`GET /api/students?per_page=1`

```json
{
  "data": [
    {
      "id": 1,
      "nim": "24010001",
      "name": "Nama Mahasiswa",
      "email": "nama@example.com",
      "phone": null,
      "program": "Informatika",
      "entry_year": 2024,
      "status": "aktif",
      "has_account": false,
      "photo": null
    }
  ],
  "meta": {
    "page": 1,
    "per_page": 1,
    "total": 44,
    "pages": 44
  }
}
```

Bentuk setiap objek didefinisikan di `application/routes/serializers.py`.

Diperbarui 26-12-2026.
