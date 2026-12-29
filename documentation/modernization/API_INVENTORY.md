# API INVENTORY — SMART ACADEMIC AUTOMATION SYSTEM (SAAS)

**Sumber Kebenaran:** Pemeriksaan langsung kode sumber `application/routes/*.py`, `application/routes/serializers.py`, `application/utils/api.py`, dan `application/permissions.py`.  
**Total Endpoint Terdaftar:** **99 Endpoint REST API (`/api/*`)** + **23 Route Web/System (`pages.bp`)** = **122 Route**.

---

## Konvensi Kontrak REST API Eksisting

1. **Autentikasi:** Menggunakan cookie sesi Flask (`session`, `HttpOnly`, `SameSite=Lax`, berlaku 8 jam). Semua endpoint `/api/*` wajib login kecuali `POST /api/auth/login`.
2. **Proteksi CSRF:** Seluruh metode mutasi (`POST`, `PUT`, `DELETE`) wajib menyertakan header `X-CSRFToken` yang valid untuk sesi aktif (termasuk `POST /api/auth/login`). Kegagalan CSRF mengembalikan `HTTP 400` dengan `error.code = "csrf_failed"`.
3. **Aturan Kata Sandi Sementara (`must_change_password`):** Bila `current_user.must_change_password == True`, seluruh endpoint yang memiliki `permission != None` menolak permintaan dengan `HTTP 403` (`"Ganti kata sandi sementara Anda terlebih dahulu."`). Hanya `/api/auth/me`, `/api/auth/password`, dan `/api/auth/logout` yang diizinkan.
4. **Parameter Paginasi Standar (`PAGE_QUERY`):**
   - `page`: integer `>= 1` (default `1`)
   - `per_page`: integer `1..100` (default `20`)
   - `sort`: string maks 40 karakter (awalan `-` berarti menurun/descending)
   - `q`: string pencarian maks 80 karakter
5. **Amplop Respons JSON Standar:**
   - Sukses objek/aksi: `{"data": <Object | Array>}`
   - Sukses daftar terpaginasi: `{"data": [...], "meta": {"page": 1, "per_page": 20, "total": 44, "pages": 3, ...}}`
   - Gagal/Error: `{"error": {"code": "<kode>", "message": "<pesan>", "fields": {"<field>": "<pesan_field>"}}}`
6. **Kode Status HTTP:** `200` (OK), `201` (Created), `202` (Accepted/Queued), `400` (`bad_request` / `csrf_failed`), `401` (`unauthorized`), `403` (`forbidden`), `404` (`not_found` — termasuk data di luar cakupan peran), `409` (`conflict`), `413` (`request_entity_too_large` > 11 MB), `422` (`validation_error`), `500` (`server_error`).

---

## Referensi Struktur Objek Serializer (`application/routes/serializers.py`)

- **`User`:** `{ id, username, full_name, email, role, is_enabled, must_change_password, photo, last_login_at }`
- **`Me` (`/api/auth/me` & `/api/auth/login`):** `{ ...User, permissions: string[], preferences: { theme, motion, sound, browser }, identity: { name, nim, entry_year, program, status, email, semester } | { name, nidn, program, email } | null }`
- **`Student`:** `{ id, nim, name, email, phone, program, entry_year, status, has_account, photo }`
- **`Lecturer`:** `{ id, nidn, name, email, phone, program, status, has_account, photo }`
- **`Course`:** `{ id, code, name, credits, is_active, lecturers: string[] }`
- **`Semester`:** `{ id, code, name, start_date, end_date, is_active }`
- **`Class` (`klass`):** `{ id, code, label, course_id, course_code, course_name, credits, semester_id, semester_name, semester_active, lecturer_id, lecturer_name, room, schedule, capacity, members }`
- **`Meeting`:** `{ id, class_id, number, date, topic, description, status }`
- **`GradeComponent`:** `{ id, name, kind, weight, from_assignments, planned }`
- **`GradeRow`:** `{ enrollment_id, student_id, nim, name, photo, class_id, class_label, semester_name, credits, scores: Record<componentId, number|null>, assessed, missing: string[], final_score, letter, is_passed }`
- **`PresenceRow`:** `{ enrollment_id, student_id, class_id, nim, name, entry_year, photo, class_label, class_short, held, present, izin, sakit, alpa, percent, risk, zone }`
- **`Assignment`:** `{ id, title, description, kind, status, weight, component_id, component_name, due_at, allow_late, published_at, meeting_id, meeting_number, class_id, class_label }` (+ untuk mahasiswa: `submission: Submission|null`; untuk admin/dosen: `members, submitted, graded, waiting`)
- **`Submission`:** `{ id, answer, link, file_name, submitted_at, late, score, feedback, graded_at }`
- **`Imported`:** `{ id, kind, source, filename, status, total_rows, valid_rows, errors: Array<{row, nim?, fields}>, class_id, class_label, report, created_at, user }`
- **`Alert`:** `{ id, rule, priority, status, title, message, class_id, class_label, occurrences, created_at, last_seen_at, acknowledged_by, acknowledged_at, resolved_by, resolved_at, resolution_note }`
- **`Notification`:** `{ id, priority, title, body, link, category, source, created_at, read_at }`
- **`Delivery`:** `{ id, recipient, title, status, attempts, created_at, sent_at, next_attempt_at, last_error }`
- **`AutomationJob`:** `{ id, code, name, description, schedule_type, run_time, interval_minutes, is_enabled, max_retries, retry_delay_seconds, next_run_at }`
- **`AutomationRun`:** `{ id, job_id, job_name, trigger, attempt, status, created_at, started_at, finished_at, duration_ms, summary, error, requested_by }`
- **`ActivityLog`:** `{ id, created_at, actor, category, action, description, ip_address }`

---

## 1. Authentication (`application/routes/identity.py` & `pages.py`)

| Method | URL | Fungsi | Query / Path Params | Request Body | Response (`2xx`) | Auth & Permission | Role | Dependency |
|---|---|---|---|---|---|---|---|---|
| `POST` | `/api/auth/login` | Verifikasi kredensial, reset sesi baru (`session.clear()`), mulai sesi permanen | - | JSON: `{ username: str(1..50), password: str(1..200) }` | `200` `{ data: Me }` (Gagal login/terkunci: `400`) | Public + **Wajib CSRF** | Semua | Memutar sesi & token CSRF; dipakai sebelum seluruh endpoint lain |
| `POST` | `/api/auth/logout` | Mencatat audit logout, mengakhiri sesi Flask-Login, menghapus cookie sesi | - | JSON: `{}` | `200` `{ data: { message } }` | Login + CSRF (`permission=None`) | Semua | Menggugurkan sesi & token CSRF aktif |
| `GET` | `/api/auth/me` | Mengambil profil akun aktif, daftar `permissions`, `preferences`, dan `identity` akademik | - | - | `200` `{ data: Me }` | Login (`permission=None`, tetap bisa saat `must_change_password`) | Semua | Menentukan guard route, tema, animasi, dan navigasi role di frontend |
| `PUT` | `/api/auth/password` | Mengganti kata sandi sendiri, menaikkan `session_version`, mencabut flag `must_change_password`, merotasi sesi | - | JSON: `{ current_password: str, new_password: str(>=10, huruf+angka) }` | `200` `{ data: { message } }` | Login + CSRF (`permission=None`) | Semua | Menggugurkan sesi perangkat lain & merotasi token CSRF sesi saat ini |
| `GET`, `POST` | `/login` | Route login legacy berbasis HTML/WTForms (mendukung `Accept: application/json`) | Query: `next` (path lokal) | FormData WTForms: `csrf_token, username, password` | HTML `login.html` atau JSON `{ data: { redirect, name } }` (`401`/`422` saat gagal) | Public + CSRF (pada POST) | Semua | Legacy MPA login; React akan beralih ke `/api/auth/login` |
| `POST` | `/logout` | Route logout legacy berbasis form HTML | - | FormData: `csrf_token` | `302` Redirect ke `/login` | Login + CSRF | Semua | Legacy MPA logout |

---

## 2. User Management, Preferences & Profile (`application/routes/identity.py`)

| Method | URL | Fungsi | Query / Path Params | Request Body | Response (`2xx`) | Auth & Permission | Role | Dependency |
|---|---|---|---|---|---|---|---|---|
| `GET` | `/api/users` | Daftar akun pengguna dengan pencarian dan filter peran | `PAGE_QUERY` (`sort`: `username`, `full_name`, `last_login_at`), `role` (`admin\|dosen\|mahasiswa`) | - | `200` `{ data: User[], meta }` | Login, `users.manage` | `admin` | - |
| `POST` | `/api/users` | Membuat akun **administrator** baru dengan kata sandi sementara sekali tampil | - | JSON: `{ username: str(3..50, [A-Za-z0-9._-]+), full_name: str(<=120), email?: email }` | `201` `{ data: { ...User, temporary_password } }` | Login + CSRF, `users.manage` | `admin` | Akun dosen/mahasiswa dibuat lewat `/api/lecturers/<id>/account` & `/api/students/<id>/account` |
| `PUT` | `/api/users/<int:user_id>` | Mengubah nama, email, peran, dan status aktif pengguna (menolak menonaktifkan diri sendiri / admin aktif terakhir / ubah peran akun terhubung) | Path: `user_id` | JSON: `{ full_name: str, email?: email, role: Choice, is_enabled: bool }` | `200` `{ data: User }` | Login + CSRF, `users.manage` | `admin` | - |
| `POST` | `/api/users/<int:user_id>/reset-password` | Mereset kata sandi pengguna menjadi kata sandi sementara baru & menggugurkan semua sesinya | Path: `user_id` | JSON: `{}` | `200` `{ data: { username, temporary_password } }` | Login + CSRF, `users.manage` | `admin` | Memaksa target menjalankan `PUT /api/auth/password` saat login berikutnya |
| `DELETE` | `/api/users/<int:user_id>` | Menghapus akun login (data mahasiswa/dosen terkait tetap utuh dengan `user_id = NULL`) | Path: `user_id` | - | `200` `{ data: { message } }` | Login + CSRF, `users.manage` | `admin` | Menghapus foto profil terkait di `data/foto` |
| `PUT` | `/api/preferences` | Menyimpan preferensi tampilan & alarm ke tabel `user_preferences` | - | JSON: `{ theme?: 'sistem'\|'terang'\|'gelap', motion?: 'aktif'\|'minimal'\|'nonaktif', sound?: bool, browser?: bool }` | `200` `{ data: { theme, motion, sound, browser } }` | Login + CSRF, `profile.manage` | Semua | Dibaca awal melalui `/api/auth/me` |
| `PUT` | `/api/profile/photo` | Mengunggah foto profil JPG/PNG (maks 3 MB, min 96px), ditulis ulang jadi JPEG 512x512 | - | `multipart/form-data`: field `file` | `200` `{ data: { photo: string } }` | Login + CSRF, `profile.manage` | Semua | URL `photo` menunjuk ke `GET /api/photos/<user_id>?v=<hash>` |
| `DELETE` | `/api/profile/photo` | Menghapus foto profil milik sendiri | - | - | `200` `{ data: { photo: null } }` | Login + CSRF, `profile.manage` | Semua | - |
| `GET` | `/api/photos/<int:user_id>` | Mengambil biner foto profil sesuai cakupan peran (`Cache-Control: private, max-age=86400`) | Path: `user_id`, Query opsional: `v` (cache buster) | - | `200` Binary `image/jpeg` (`404` bila di luar cakupan / tidak punya foto) | Login, `photos.read` | Semua (tercakup `photo_owners`) | Dipakai komponen Avatar di seluruh tabel, daftar hadir, dan navbar |

---

## 3. Student Management (`application/routes/people.py`)

| Method | URL | Fungsi | Query / Path Params | Request Body | Response (`2xx`) | Auth & Permission | Role | Dependency |
|---|---|---|---|---|---|---|---|---|
| `GET` | `/api/students` | Daftar mahasiswa sesuai cakupan peran | `PAGE_QUERY` (`sort`: `nim`, `name`, `entry_year`, `program`), `status` (`aktif\|cuti\|lulus\|nonaktif`), `program`, `entry_year` (`1980..2100`) | - | `200` `{ data: Student[], meta }` | Login, `students.read` | Semua (Admin: semua; Dosen: peserta kelasnya; Mhs: diri sendiri) | Filter `program` diisi dari `/api/students/programs` |
| `GET` | `/api/students/programs` | Daftar unik nama program studi dalam cakupan pengguna | - | - | `200` `{ data: string[] }` | Login, `students.read` | Semua | Mengisi dropdown filter Program Studi |
| `POST` | `/api/students` | Menambah data master mahasiswa baru | - | JSON: `{ nim: str(<=20), name: str(<=120), email?: email, phone?: str, program: str(<=80), entry_year: int(1980..2100), status?: Choice }` | `201` `{ data: Student }` | Login + CSRF, `students.write` | `admin` | - |
| `GET` | `/api/students/<int:student_id>` | Detail mahasiswa beserta riwayat kelas, nilai komponen/akhir, dan persentase kehadiran | Path: `student_id` | - | `200` `{ data: { ...Student, classes: Array<GradeRow & { percent, risk, zone, held, present }> } }` | Login, `students.read` | Semua (sesuai cakupan) | Menggabungkan layanan `grading.rows` & `attendance.recap`; riwayat tiap kelas memanggil `/api/grades/enrollments/<id>/history` |
| `PUT` | `/api/students/<int:student_id>` | Mengubah data master mahasiswa | Path: `student_id` | JSON: sama dengan `POST /api/students` | `200` `{ data: Student }` | Login + CSRF, `students.write` | `admin` | - |
| `DELETE` | `/api/students/<int:student_id>` | Menghapus mahasiswa yang belum pernah terdaftar di kelas (`409` jika punya enrollment) | Path: `student_id` | - | `200` `{ data: { message } }` | Login + CSRF, `students.write` | `admin` | Ikut menghapus `User` terkait bila ada |
| `POST` | `/api/students/<int:student_id>/account` | Membuat akun login mahasiswa dengan `username = nim` dan kata sandi sementara | Path: `student_id` | JSON: `{}` | `201` `{ data: { username, temporary_password } }` | Login + CSRF, `users.manage` | `admin` | Memerlukan mahasiswa belum punya `user_id` (`409` bila sudah ada) |
| `GET` | `/api/students/export` | Mengunduh seluruh data mahasiswa ke berkas Excel | - | - | `200` Binary `.xlsx` (`Content-Disposition: attachment`) | Login, `students.export` | `admin` | - |
| `GET` | `/api/students/import/template` | Mengunduh template Excel import mahasiswa (`template-mahasiswa.xlsx`) | - | - | `200` Binary `.xlsx` | Login, `students.import` | `admin` | Dipakai untuk `POST /api/students/import` |
| `POST` | `/api/students/import` | Langkah 1 import mahasiswa: validasi berkas `.xlsx` (maks 5 MB, 2000 baris) tanpa menyimpan ke tabel `students` | - | `multipart/form-data`: field `file` (`.xlsx`) | `201` `{ data: { id, filename, status, total_rows, valid_rows, errors, preview } }` | Login + CSRF, `students.import` | `admin` | Menghasilkan `import_id` untuk langkah commit |
| `POST` | `/api/students/import/<int:import_id>/commit` | Langkah 2 import mahasiswa: menyimpan seluruh baris valid dari import berstatus `validated` | Path: `import_id` | JSON: `{}` | `200` `{ data: { saved: number } }` | Login + CSRF, `students.import` | `admin` | Bergantung pada `POST /api/students/import` |

---

## 4. Lecturer Management (`application/routes/people.py`)

| Method | URL | Fungsi | Query / Path Params | Request Body | Response (`2xx`) | Auth & Permission | Role | Dependency |
|---|---|---|---|---|---|---|---|---|
| `GET` | `/api/lecturers` | Daftar dosen dengan pencarian dan filter status | `PAGE_QUERY` (`sort`: `nidn`, `name`, `program`), `status` (`aktif\|nonaktif`) | - | `200` `{ data: Lecturer[], meta }` | Login, `lecturers.read` | `admin`, `dosen` | Dipakai halaman Dosen & dropdown form Kelas |
| `POST` | `/api/lecturers` | Menambah data dosen baru | - | JSON: `{ nidn: str(<=20), name: str(<=120), email?: email, phone?: str, program: str(<=80), status?: 'aktif'\|'nonaktif' }` | `201` `{ data: Lecturer }` | Login + CSRF, `lecturers.write` | `admin` | - |
| `GET` | `/api/lecturers/<int:lecturer_id>` | Detail dosen beserta daftar kelas yang diampu lintas semester | Path: `lecturer_id` | - | `200` `{ data: { ...Lecturer, classes: Class[] } }` | Login, `lecturers.read` | `admin`, `dosen` | - |
| `PUT` | `/api/lecturers/<int:lecturer_id>` | Mengubah data dosen | Path: `lecturer_id` | JSON: sama dengan `POST /api/lecturers` | `200` `{ data: Lecturer }` | Login + CSRF, `lecturers.write` | `admin` | - |
| `DELETE` | `/api/lecturers/<int:lecturer_id>` | Menghapus dosen yang belum pernah mengampu kelas (`409` bila mengampu kelas) | Path: `lecturer_id` | - | `200` `{ data: { message } }` | Login + CSRF, `lecturers.write` | `admin` | Ikut menghapus `User` terkait bila ada |
| `POST` | `/api/lecturers/<int:lecturer_id>/account` | Membuat akun login dosen dengan `username = nidn` dan kata sandi sementara | Path: `lecturer_id` | JSON: `{}` | `201` `{ data: { username, temporary_password } }` | Login + CSRF, `users.manage` | `admin` | - |

---

## 5. Academic Management — Semesters (`application/routes/academic.py`)

| Method | URL | Fungsi | Query / Path Params | Request Body | Response (`2xx`) | Auth & Permission | Role | Dependency |
|---|---|---|---|---|---|---|---|---|
| `GET` | `/api/semesters` | Daftar periode semester akademik | `PAGE_QUERY` (`sort`: `code`, `start_date`, default `-start_date`) | - | `200` `{ data: Semester[], meta }` | Login, `classes.read` | Semua | Dipakai filter halaman Kelas & penentu semester aktif |
| `POST` | `/api/semesters` | Menambah semester baru (bila `is_active=true`, menonaktifkan semester aktif sebelumnya) | - | JSON: `{ code: str(<=10), name: str(<=60), start_date: YYYY-MM-DD, end_date: YYYY-MM-DD, is_active?: bool }` | `201` `{ data: Semester }` | Login + CSRF, `classes.write` | `admin` | - |
| `PUT` | `/api/semesters/<int:semester_id>` | Mengubah semester (menolak mematikan satu-satunya semester aktif tanpa mengaktifkan yang lain) | Path: `semester_id` | JSON: sama dengan `POST /api/semesters` | `200` `{ data: Semester }` | Login + CSRF, `classes.write` | `admin` | - |
| `DELETE` | `/api/semesters/<int:semester_id>` | Menghapus semester kosong yang tidak aktif (`409` bila aktif atau punya kelas) | Path: `semester_id` | - | `200` `{ data: { message } }` | Login + CSRF, `classes.write` | `admin` | - |

---

## 6. Course Management (`application/routes/academic.py`)

| Method | URL | Fungsi | Query / Path Params | Request Body | Response (`2xx`) | Auth & Permission | Role | Dependency |
|---|---|---|---|---|---|---|---|---|
| `GET` | `/api/courses` | Daftar mata kuliah beserta nama dosen pengampu pada semester aktif | `PAGE_QUERY` (`sort`: `code`, `name`, `credits`), `is_active` (`bool`) | - | `200` `{ data: Course[], meta }` | Login, `courses.read` | Semua | Dipakai halaman Mata Kuliah & dropdown form Kelas |
| `POST` | `/api/courses` | Menambah mata kuliah baru | - | JSON: `{ code: str(<=20), name: str(<=120), credits: int(1..6), is_active?: bool }` | `201` `{ data: Course }` | Login + CSRF, `courses.write` | `admin` | - |
| `PUT` | `/api/courses/<int:course_id>` | Mengubah mata kuliah | Path: `course_id` | JSON: sama dengan `POST /api/courses` | `200` `{ data: Course }` | Login + CSRF, `courses.write` | `admin` | - |
| `DELETE` | `/api/courses/<int:course_id>` | Menghapus mata kuliah yang belum punya kelas (`409` bila punya kelas) | Path: `course_id` | - | `200` `{ data: { message } }` | Login + CSRF, `courses.write` | `admin` | - |

---

## 7. Class & Enrollment Management (`application/routes/academic.py`)

| Method | URL | Fungsi | Query / Path Params | Request Body | Response (`2xx`) | Auth & Permission | Role | Dependency |
|---|---|---|---|---|---|---|---|---|
| `GET` | `/api/classes` | Daftar kelas sesuai cakupan peran | `PAGE_QUERY` (`sort`: `course`, `code`, `lecturer`), `semester_id` (`int`), `active` (`bool`) | - | `200` `{ data: Class[], meta }` | Login, `classes.read` | Semua (tercakup peran) | - |
| `POST` | `/api/classes` | Membuat kelas baru dan otomatis mengisi komponen nilai bawaan dari Pengaturan (`20/40/40`) | - | JSON: `{ course_id: int, semester_id: int, lecturer_id: int, code: str(<=10), room?: str(<=40), schedule?: str(<=60), capacity?: int(1..500) }` | `201` `{ data: Class }` | Login + CSRF, `classes.write` | `admin` | Memerlukan `Course` aktif, `Lecturer` aktif, dan `Semester` valid |
| `GET` | `/api/classes/<int:class_id>` | Detail satu kelas dalam cakupan peran | Path: `class_id` | - | `200` `{ data: Class }` | Login, `classes.read` | Semua (tercakup peran) | Header utama halaman `/kelas/<id>` |
| `PUT` | `/api/classes/<int:class_id>` | Mengubah kelas (menolak kapasitas di bawah jumlah peserta atau ubah MK/semester saat sudah ada peserta) | Path: `class_id` | JSON: sama dengan `POST /api/classes` | `200` `{ data: Class }` | Login + CSRF, `classes.write` | `admin` | - |
| `DELETE` | `/api/classes/<int:class_id>` | Menghapus kelas kosong tanpa peserta dan tanpa pertemuan | Path: `class_id` | - | `200` `{ data: { message } }` | Login + CSRF, `classes.write` | `admin` | - |
| `GET` | `/api/enrollments` | Daftar peserta kelas sesuai cakupan peran | `PAGE_QUERY` (`sort`: `nim`, `name`), `class_id` (`int`) | - | `200` `{ data: Array<{ id, class_id, class_label, student_id, nim, name, entry_year, photo, program, status }>, meta }` | Login, `enrollments.read` | Semua (tercakup peran) | Tab Peserta pada `/kelas/<id>` |
| `GET` | `/api/enrollments/candidates` | Daftar mahasiswa aktif yang belum mengambil mata kuliah kelas target pada semester yang sama | `PAGE_QUERY` (`sort`: `nim`), `class_id` (`int`, **wajib**) | - | `200` `{ data: Student[], meta }` | Login, `enrollments.write` | `admin` | Mengisi modal pendaftaran peserta ke kelas |
| `POST` | `/api/enrollments` | Mendaftarkan satu atau banyak mahasiswa ke kelas secara atomik (`FOR UPDATE` lock pada `Class`) | - | JSON: `{ class_id: int, items: Array<{ student_id: int }> }` | `201` `{ data: { enrolled: number } }` | Login + CSRF, `enrollments.write` | `admin` | Memvalidasi sisa kapasitas kelas & duplikasi mata kuliah se-semester |
| `DELETE` | `/api/enrollments/<int:enrollment_id>` | Mengeluarkan peserta kelas yang belum punya nilai, tugas, atau presensi | Path: `enrollment_id` | - | `200` `{ data: { message } }` | Login + CSRF, `enrollments.write` | `admin` | Ikut membersihkan alert kehadiran/nilai peserta di kelas tersebut |

---

## 8. Attendance & Meetings (`application/routes/activity.py`)

| Method | URL | Fungsi | Query / Path Params | Request Body | Response (`2xx`) | Auth & Permission | Role | Dependency |
|---|---|---|---|---|---|---|---|---|
| `GET` | `/api/attendance` | Rekap kehadiran per peserta kelas (semester aktif secara default, atau satu kelas spesifik) | `class_id` (`int`), `risk_only` (`bool`, default `false`) | - | `200` `{ data: PresenceRow[] }` | Login, `attendance.read` | Semua (tercakup peran) | Dipakai tab Rekap Kehadiran di `/presensi` dan `/kelas/<id>#kehadiran` |
| `GET` | `/api/attendance/classes/<int:class_id>/meetings` | Daftar seluruh pertemuan pada satu kelas urut nomor pertemuan | Path: `class_id` | - | `200` `{ data: Meeting[] }` | Login, `attendance.read` | Semua (tercakup peran) | Dipakai tab Pertemuan, Daftar Hadir, dan modal Tugas |
| `POST` | `/api/attendance/classes/<int:class_id>/meetings` | Menambah pertemuan baru (nomor `1..32`, tanggal wajib di dalam rentang tanggal semester kelas) | Path: `class_id` | JSON: `{ number: int(1..32), date: YYYY-MM-DD, topic?: str(<=160), description?: str(<=1000), status?: 'terjadwal'\|'batal' }` | `201` `{ data: Meeting }` | Login + CSRF, `attendance.write` | `admin`, `dosen` (kelasnya) | Status `berlangsung` hanya terisi otomatis saat presensi disimpan |
| `PUT` | `/api/attendance/meetings/<int:meeting_id>` | Mengubah jadwal/materi/status pertemuan dan menghitung ulang alert kehadiran kelas | Path: `meeting_id` | JSON: `{ number: int, date: YYYY-MM-DD, topic?: str, description?: str, status?: 'terjadwal'\|'berlangsung'\|'batal' }` | `200` `{ data: Meeting }` | Login + CSRF, `attendance.write` | `admin`, `dosen` (kelasnya) | Memicu `alerts.check_attendance` |
| `DELETE` | `/api/attendance/meetings/<int:meeting_id>` | Menghapus pertemuan yang belum memiliki presensi dan tugas (`409` jika sudah ada) | Path: `meeting_id` | - | `200` `{ data: { message } }` | Login + CSRF, `attendance.write` | `admin`, `dosen` (kelasnya) | - |
| `GET` | `/api/attendance/meetings/<int:meeting_id>` | Mengambil lembar daftar hadir satu pertemuan beserta foto & status tiap peserta | Path: `meeting_id` | - | `200` `{ data: { ...Meeting, class_label, items: Array<{ enrollment_id, student_id, nim, name, entry_year, photo, status, note, arrived_at }> } }` | Login, `attendance.write` | `admin`, `dosen` (kelasnya) | Dipakai editor Daftar Hadir (`features/roster.js`) |
| `PUT` | `/api/attendance/meetings/<int:meeting_id>/records` | Menyimpan presensi seluruh peserta pada satu pertemuan, mengubah status pertemuan jadi `berlangsung`, dan mengecek alert batas kehadiran | Path: `meeting_id` | JSON: `{ items: Array<{ enrollment_id: int, status: 'hadir'\|'izin'\|'sakit'\|'alpa', note?: str(<=160), arrived_at?: 'HH:MM' }> }` | `200` `{ data: { saved: number, alerts: { created, escalated, repeated, suppressed, resolved } } }` | Login + CSRF, `attendance.write` | `admin`, `dosen` (kelasnya) | Menolak pengisian untuk pertemuan `batal` atau tanggal masa depan (`400`) |
| `GET` | `/api/attendance/meetings/<int:meeting_id>/export` | Mengunduh daftar hadir satu pertemuan ke PDF atau Excel | Path: `meeting_id`, Query: `format` (`pdf\|xlsx`, **wajib**) | - | `200` Binary `.pdf` / `.xlsx` | Login, `attendance.write` | `admin`, `dosen` (kelasnya) | - |

---

## 9. Assignment Management (`application/routes/assignments.py`)

| Method | URL | Fungsi | Query / Path Params | Request Body | Response (`2xx`) | Auth & Permission | Role | Dependency |
|---|---|---|---|---|---|---|---|---|
| `GET` | `/api/assignments` | Daftar tugas sesuai cakupan peran (mahasiswa tidak melihat draf; disertai progres pengumpulan/penilaian) | `PAGE_QUERY` (`sort`: `due_at`, `title`, `id`), `class_id` (`int`), `meeting_id` (`int`), `status` (`draf\|aktif\|ditutup`), `todo` (`bool`), `active` (`bool`) | - | `200` `{ data: Assignment[], meta }` | Login, `assignments.read` | Semua (tercakup peran) | Query `todo=true`: bagi mahasiswa berarti tugas aktif belum dikumpulkan; bagi dosen berarti ada pengumpulan menunggu dinilai |
| `POST` | `/api/assignments` | Membuat tugas pada satu pertemuan (mengirim notifikasi in-app ke peserta kelas bila `status='aktif'`) | - | JSON: `{ meeting_id: int, title: str(<=160), description?: str(<=5000), kind: 'tugas'\|'kuis'\|'praktikum'\|'proyek'\|'presentasi', component_id?: int, weight?: dec(0..100), due_at: 'YYYY-MM-DDTHH:MM', allow_late?: bool, status: 'draf'\|'aktif'\|'ditutup' }` | `201` `{ data: Assignment }` | Login + CSRF, `assignments.write` | `admin`, `dosen` (kelasnya) | Memerlukan `Meeting` tidak batal & sisa bobot `GradeComponent` mencukupi; menghitung ulang nilai kelas |
| `GET` | `/api/assignments/<int:assignment_id>` | Detail satu tugas (mahasiswa ikut menerima objek `submission` miliknya; staf menerima statistik `members, submitted, graded, waiting`) | Path: `assignment_id` | - | `200` `{ data: Assignment }` | Login, `assignments.read` | Semua (tercakup peran) | Halaman `/tugas/<id>` |
| `PUT` | `/api/assignments/<int:assignment_id>` | Mengubah tugas dan menghitung ulang nilai akhir bila bobot/komponen berubah | Path: `assignment_id` | JSON: sama dengan `POST /api/assignments` | `200` `{ data: Assignment }` | Login + CSRF, `assignments.write` | `admin`, `dosen` (kelasnya) | Menolak pengembalian ke `draf` bila sudah ada pengumpulan (`409`) |
| `DELETE` | `/api/assignments/<int:assignment_id>` | Menghapus tugas yang belum memiliki pengumpulan/nilai (`409` bila sudah ada) | Path: `assignment_id` | - | `200` `{ data: { message } }` | Login + CSRF, `assignments.write` | `admin`, `dosen` (kelasnya) | Menghitung ulang nilai akhir bila tugas memiliki komponen |

---

## 10. Submission & Assignment Grading (`application/routes/assignments.py`)

| Method | URL | Fungsi | Query / Path Params | Request Body | Response (`2xx`) | Auth & Permission | Role | Dependency |
|---|---|---|---|---|---|---|---|---|
| `POST` | `/api/assignments/<int:assignment_id>/submission` | Mahasiswa mengumpulkan atau memperbarui jawaban tugas (terkunci `409` setelah dinilai atau lewat deadline saat `allow_late=false`) | Path: `assignment_id` | `multipart/form-data`: `answer` (`str<=10000`), `link` (`http/https <=500`), `file` (opsional `<=10 MB`, ekstensi `pdf, docx, xlsx, pptx, zip, jpg, jpeg, png, txt, py, sql`) | `201` `{ data: Submission }` | Login + CSRF, `submissions.write` | **Hanya `mahasiswa`** peserta kelas tersebut | Minimal salah satu dari `answer`, `link`, atau `file` wajib terisi |
| `GET` | `/api/assignments/<int:assignment_id>/submissions` | Daftar seluruh peserta kelas beserta status dan isi pengumpulan masing-masing untuk satu tugas | Path: `assignment_id` | - | `200` `{ data: Array<{ enrollment_id, nim, name, entry_year, photo, submission: Submission\|null }> }` | Login, `assignments.write` | `admin`, `dosen` (kelasnya) | Tabel pemeriksaan tugas di `/tugas/<id>` |
| `PUT` | `/api/assignments/<int:assignment_id>/scores` | Memberi nilai (`0..100`) & feedback tugas, mengirim notifikasi nilai ke mahasiswa, mencatat `GradeHistory`, dan menghitung ulang nilai akhir kelas | Path: `assignment_id` | JSON: `{ items: Array<{ enrollment_id: int, score?: dec(0..100)\|null, feedback?: str(<=1000) }> }` | `200` `{ data: { saved: number } }` | Login + CSRF, `assignments.write` | `admin`, `dosen` (kelasnya) | Memicu `grading.recalculate` & `alerts.check_grades` bila tugas terhubung ke komponen nilai |
| `GET` | `/api/submissions/<int:submission_id>/file` | Mengunduh berkas lampiran pengumpulan tugas | Path: `submission_id` | - | `200` Binary `application/octet-stream` (`Content-Disposition: attachment`) | Login, `assignments.read` | Semua dalam cakupan `scope.enrollments` (Admin, Dosen kelas, atau Mahasiswa pemiliknya sendiri) | - |

---

## 11. Grading, Components & Gradebook File Imports (`application/routes/activity.py`)

| Method | URL | Fungsi | Query / Path Params | Request Body | Response (`2xx`) | Auth & Permission | Role | Dependency |
|---|---|---|---|---|---|---|---|---|
| `GET` | `/api/grades` | Rekap nilai komponen, bobot yang sudah dinilai, komponen kurang (`missing`), nilai akhir, huruf, dan kelulusan (maks 2.000 baris) | `class_id` (`int`), `active` (`bool`, default `true`) | - | `200` `{ data: GradeRow[], meta: { components: Record<classId, GradeComponent[]> } }` | Login, `grades.read` | Semua (tercakup peran) | Dipakai halaman `/nilai` dan tab Nilai di `/kelas/<id>#nilai` |
| `PUT` | `/api/grades/classes/<int:class_id>` | Menyimpan nilai komponen manual satu kelas (`score: null` menghapus nilai komponen), mencatat `GradeHistory`, menghitung nilai akhir, dan mengecek alert nilai | Path: `class_id` | JSON: `{ items: Array<{ enrollment_id: int, scores: Array<{ component_id: int, score: dec(0..100)\|null }> }> }` | `200` `{ data: { saved: number } }` | Login + CSRF, `grades.write` | `admin`, `dosen` (kelasnya) | Menolak pengisian manual pada komponen yang memiliki tugas (`409`) |
| `GET` | `/api/grades/classes/<int:class_id>/components` | Mengambil daftar komponen penilaian satu kelas beserta bobot rencana tugasnya (`planned`) | Path: `class_id` | - | `200` `{ data: GradeComponent[] }` | Login, `grades.read` | Semua (tercakup peran) | Dipakai modal Tugas dan tab Nilai |
| `PUT` | `/api/grades/classes/<int:class_id>/components` | Mengganti susunan komposisi nilai satu kelas (total bobot wajib tepat `100%`) dan menghitung ulang nilai akhir | Path: `class_id` | JSON: `{ items: Array<{ id?: int, name: str(<=60), kind: 'tugas'\|'uts'\|'uas'\|'lainnya', weight: dec(0.01..100) }> }` | `200` `{ data: { items: GradeComponent[], recalculated: number } }` | Login + CSRF, `grades.write` | `admin`, `dosen` (kelasnya) | Menolak penghapusan komponen yang sudah berisi nilai/tugas (`409`) |
| `GET` | `/api/grades/enrollments/<int:enrollment_id>/history` | Mengambil riwayat perubahan nilai (maks 200 entri terbaru) untuk satu peserta kelas | Path: `enrollment_id` | - | `200` `{ data: Array<{ item, old, new, source, by, at }> }` | Login, `grades.read` | Semua (tercakup peran) | Modal Riwayat Nilai di `/kelas/<id>#nilai` dan `/mahasiswa/<id>` |
| `GET` | `/api/imports/template/<any(nilai,presensi):kind>/<int:class_id>` | Mengunduh template Excel siap isi berisi peserta kelas untuk pengisian `nilai` atau `presensi` | Path: `kind` (`nilai\|presensi`), `class_id` | - | `200` Binary `.xlsx` | Login, `grades.write` | `admin`, `dosen` (kelasnya) | Dipakai pada dialog *"Isi dari berkas"* di halaman Kelas / Presensi |
| `POST` | `/api/imports/<any(nilai,presensi):kind>/<int:class_id>` | Langkah 1 unggah berkas nilai/presensi satu kelas (`.xlsx`/`.csv`, maks 5 MB): validasi tanpa menyimpan | Path: `kind` (`nilai\|presensi`), `class_id` | `multipart/form-data`: field `file` | `201` `{ data: Imported }` | Login + CSRF, `grades.write` | `admin`, `dosen` (kelasnya) | Menghasilkan `import_id` untuk `/api/imports/<id>/commit` |
| `POST` | `/api/imports/<int:import_id>/commit` | Langkah 2 unggah berkas nilai/presensi: menerapkan baris valid, menghitung ulang nilai/alert, dan membuat laporan PDF & Excel di `data/laporan` | Path: `import_id` | JSON: `{}` | `200` `{ data: { ...Imported, changed: number } }` | Login + CSRF, `grades.write` | `admin`, `dosen` (kelasnya) | Menghasilkan nama `report` untuk diunduh melalui `/api/imports/<id>/report` |
| `GET` | `/api/imports/<int:import_id>/report` | Mengunduh laporan hasil pemrosesan berkas nilai/presensi (baik dari unggahan web maupun worker) | Path: `import_id`, Query: `format` (`pdf\|xlsx`, **wajib**) | - | `200` Binary `.pdf` / `.xlsx` | Login, `reports.read` | `admin`, `dosen` (kelasnya) | - |

---

## 12. Alerts & Notifications (`application/routes/communication.py`)

| Method | URL | Fungsi | Query / Path Params | Request Body | Response (`2xx`) | Auth & Permission | Role | Dependency |
|---|---|---|---|---|---|---|---|---|
| `GET` | `/api/alerts` | Daftar alert aktif maupun riwayat selesai sesuai cakupan peran | `PAGE_QUERY` (`sort`: `created_at`, `last_seen_at`), `status` (`active\|acknowledged\|resolved`), `priority` (`critical\|warning\|information\|recovery`), `open` (`bool`) | - | `200` `{ data: Alert[], meta }` | Login, `alerts.read` | Semua (tercakup peran) | - |
| `GET` | `/api/alerts/<int:alert_id>` | Detail satu alert dalam cakupan peran | Path: `alert_id` | - | `200` `{ data: Alert }` | Login, `alerts.read` | Semua (tercakup peran) | Dipakai deep-link `/alert?id=<alert_id>` dari notifikasi |
| `POST` | `/api/alerts/<int:alert_id>/acknowledge` | Menandai alert berstatus `active` menjadi `acknowledged` | Path: `alert_id` | JSON: `{}` | `200` `{ data: Alert }` | Login + CSRF, `alerts.manage` | `admin`, `dosen` (kelasnya) | Menolak `409` bila status bukan `active` |
| `POST` | `/api/alerts/<int:alert_id>/resolve` | Menyelesaikan alert secara manual dengan catatan penanganan (mengaktifkan masa *suppression*) | Path: `alert_id` | JSON: `{ note?: str(<=255) }` | `200` `{ data: Alert }` | Login + CSRF, `alerts.manage` | `admin`, `dosen` (kelasnya) | Menolak `409` bila sudah `resolved` |
| `GET` | `/api/notifications` | Kotak masuk notifikasi `in_app` milik pengguna saat ini beserta jumlah total/belum dibaca/sudah dibaca | `PAGE_QUERY` (`sort`: `created_at`, `id`), `unread` (`bool`), `category` (`kehadiran\|nilai\|tugas\|sistem`), `priority` (`Choice`) | - | `200` `{ data: Notification[], meta: { ...pageMeta, counts: { all, unread, read } } }` | Login, `notifications.read` | Semua (milik sendiri) | Dipakai popover lonceng Topbar (`per_page=6`) & halaman `/notifikasi` |
| `GET` | `/api/notifications/poll` | Polling ringan untuk memeriksa jumlah unread & hingga 5 notifikasi baru sejak ID tertentu | Query: `after` (`int >= 0`, default `0`) | - | `200` `{ data: { unread: number, items: Notification[], interval: number, alarm_priority: string } }` | Login, `notifications.read` | Semua | Menyetir interval polling dinamis & pemicu bunyi alarm browser |
| `PUT` | `/api/notifications/<int:notification_id>` | Menandai satu notifikasi sudah dibaca atau belum dibaca | Path: `notification_id` | JSON: `{ read: bool }` | `200` `{ data: Notification }` | Login + CSRF, `notifications.read` | Semua (milik sendiri) | Dipanggil juga dengan `keepalive: true` saat klik link notifikasi |
| `DELETE` | `/api/notifications/<int:notification_id>` | Menghapus permanen satu notifikasi milik sendiri | Path: `notification_id` | - | `200` `{ data: { deleted: 1 } }` | Login + CSRF, `notifications.read` | Semua (milik sendiri) | - |
| `POST` | `/api/notifications/bulk` | Menandai dibaca, belum dibaca, atau menghapus terpilih / seluruh notifikasi milik sendiri | - | JSON: `{ action: 'read'\|'unread'\|'delete', all?: bool, items?: Array<{ id: int }> }` (`all` dan `items` tidak boleh kosong bersamaan) | `200` `{ data: { changed: number } }` | Login + CSRF, `notifications.read` | Semua (milik sendiri) | - |
| `GET` | `/api/notifications/deliveries` | Daftar antrean dan riwayat pengiriman email beserta indikator `smtp_configured` | `PAGE_QUERY` (`sort`: `created_at`), `status` (`pending\|sent\|failed\|retrying`) | - | `200` `{ data: Delivery[], meta: { ...pageMeta, smtp_configured: bool } }` | Login, `notifications.manage` | `admin` | Tab Pengiriman Email di `/notifikasi#email` |
| `GET` | `/api/notifications/deliveries/<int:notification_id>` | Detail isi email dan log setiap percobaan pengiriman (`notification_logs`) | Path: `notification_id` | - | `200` `{ data: { ...Delivery, body: string, logs: Array<{ attempt, status, error, at }> } }` | Login, `notifications.manage` | `admin` | - |
| `POST` | `/api/notifications/deliveries/<int:notification_id>/retry` | Memasukkan kembali email berstatus `failed` atau `retrying` ke antrean `pending` | Path: `notification_id` | JSON: `{}` | `200` `{ data: Delivery }` | Login + CSRF, `notifications.manage` | `admin` | Diproses oleh job worker `email_dispatch` |

---

## 13. Reporting (`application/routes/reporting.py`)

| Method | URL | Fungsi | Query / Path Params | Request Body | Response (`2xx`) | Auth & Permission | Role | Dependency |
|---|---|---|---|---|---|---|---|---|
| `GET` | `/api/reports/<any(mahasiswa,dosen,nilai,presensi,alert,otomatisasi):kind>` | Menghasilkan dan mengunduh laporan PDF atau Excel secara langsung (mencatat audit export) | Path: `kind`, Query: `format` (`pdf\|xlsx`, **wajib**), `class_id` (`int`, opsional untuk `nilai` & `presensi`) | - | `200` Binary `.pdf` / `.xlsx` | Login, `reports.read` (Dosen dibatasi **hanya** `nilai` & `presensi` di kelasnya; jenis lain `403`) | `admin` (semua 6 jenis), `dosen` (`nilai`, `presensi`) | Filter daftar kelas di UI mengambil dari `GET /api/classes?active=true` |
| `GET` | `/api/reports/daily` | Daftar maks 60 berkas PDF laporan harian terbaru buatan job worker `daily_report` | - | - | `200` `{ data: Array<{ name: string, size: number }> }` | Login, `reports.all` | `admin` | Berkas dibuat oleh worker di `reports/daily/` |
| `GET` | `/api/reports/daily/<name>` | Mengunduh satu PDF laporan harian (`laporan-harian-YYYYMMDD.pdf`) | Path: `name` (divalidasi regex `^laporan-harian-\d{8}\.pdf$`) | - | `200` Binary `application/pdf` | Login, `reports.all` | `admin` | - |

---

## 14. Automation (`application/routes/automation.py`)

| Method | URL | Fungsi | Query / Path Params | Request Body | Response (`2xx`) | Auth & Permission | Role | Dependency |
|---|---|---|---|---|---|---|---|---|
| `GET` | `/api/automation` | Mengambil status heartbeat worker (`online, last_beat_at, host, started_at`) dan daftar ke-8 konfigurasi job | - | - | `200` `{ data: { worker: WorkerStatus, jobs: AutomationJob[] } }` | Login, `automation.manage` | `admin` | - |
| `PUT` | `/api/automation/jobs/<int:job_id>` | Mengubah jadwal (`run_time` untuk `daily` atau `interval_minutes` untuk `interval`), status aktif, dan kebijakan retry job | Path: `job_id` | JSON: `{ is_enabled: bool, run_time?: 'HH:MM', interval_minutes?: int(1..1440), max_retries: int(0..10), retry_delay_seconds: int(5..3600) }` | `200` `{ data: AutomationJob }` | Login + CSRF, `automation.manage` | `admin` | Dibaca otomatis oleh `ScheduleSync` worker dalam <= 10 detik |
| `POST` | `/api/automation/jobs/<int:job_id>/run` | Memasukkan permintaan eksekusi job manual ke tabel `automation_logs` (`status='queued'`) untuk dijalankan worker | Path: `job_id` | JSON: `{}` | `202` `{ data: AutomationRun }` (`409` bila masih ada eksekusi manual yang `queued`/`running` untuk job yang sama) | Login + CSRF, `automation.manage` | `admin` | Diambil oleh `runner.drain` worker setiap 5 detik |
| `GET` | `/api/automation/runs` | Riwayat eksekusi seluruh job oleh worker | `PAGE_QUERY` (`sort`: `id`, default `-id`), `job_id` (`int`), `status` (`queued\|running\|success\|failed`) | - | `200` `{ data: AutomationRun[], meta }` | Login, `automation.manage` | `admin` | - |
| `GET` | `/api/automation/files` | Riwayat berkas nilai dan presensi yang sudah diproses beserta path `data/masuk` dan daftar berkas yang sedang menunggu worker | `PAGE_QUERY` (`sort`: `id`, default `-id`) | - | `200` `{ data: Imported[], meta: { ...pageMeta, folder: string, waiting: string[] } }` | Login, `automation.manage` | `admin` |Laporan tiap baris diunduh melalui `/api/imports/<id>/report` |
| `POST` | `/api/automation/files` | Memvalidasi keterbacaan berkas `.xlsx`/`.csv` lalu meletakkannya secara atomik ke `data/masuk` dan mengantrekan job `file_import` | - | `multipart/form-data`: field `file` (`.xlsx` atau `.csv`) | `202` `{ data: { filename: string, rows: number } }` | Login + CSRF, `automation.manage` | `admin` | Diproses oleh worker job `file_import` |

---

## 15. Dashboard (`application/routes/reporting.py` & `services/dashboard.py`)

| Method | URL | Fungsi | Query / Path Params | Request Body | Response (`2xx`) | Auth & Permission | Role | Dependency |
|---|---|---|---|---|---|---|---|---|
| `GET` | `/api/dashboard` | Mengembalikan seluruh data aktual dashboard yang disesuaikan dengan peran pengguna aktif | - | - | `200` `{ data: AdminDashboard \| LecturerDashboard \| StudentDashboard }` (rincian struktur di bawah) | Login, `dashboard.read` | Semua | Sumber data tunggal untuk seluruh kartu statistik, grafik 2D, dan scene 3D dashboard |

### Struktur Payload Aktual `GET /api/dashboard` per Peran
- **Bagian Bersama (Semua Peran):**
  - `role`: `"admin" | "dosen" | "mahasiswa"`
  - `semester`: `string | null` (nama semester aktif)
  - `threshold`: `number` (batas minimal kehadiran, mis. `75.0`)
  - `attendance`: `{ average: number|null, at_risk: number, classes: Array<{ id, label, short, risk, held, present, percent, zone }>, trend: Array<{ meeting, percent }> }`
  - `grades`: `{ total: number, passed: number, average: number|null, letters: Array<{ letter, count }>, classes: Array<{ id, label, short, average, total }> }`
  - `alerts`: `{ counts: { critical, warning, information }, latest: Array<{ id, title, message, priority, status, at }> }`
- **Tambahan Khusus `admin`:**
  - `counts`: `{ classes, students, lecturers, courses }`
  - `email`: `Record<'pending'|'sent'|'failed'|'retrying', number>`
  - `automation`: `{ worker: { online, last_beat_at, host, started_at }, today: Record<status, number>, jobs: Array<{ name, enabled, status, last, next }> }`
  - `activities`: `Array<{ at, actor, text, category }>` (7 log aktivitas terbaru)
- **Tambahan Khusus `dosen`:**
  - `counts`: `{ classes, students, courses, review, unfinished }`
  - `review`: `Array<{ id, title, class_label, waiting, due_at }>` (maks 6 tugas menunggu dinilai)
  - `unfinished`: `Array<{ id, class_id, class_label, number, date, topic, schedule, room }>` (maks 6 pertemuan lampau belum diisi presensi)
  - `schedule`: `Array<{ id, class_id, class_label, number, date, topic, schedule, room }>` (maks 6 pertemuan terjadwal mulai hari ini)
- **Tambahan Khusus `mahasiswa`:**
  - `counts`: `{ classes, courses, open, submitted, assignments }`
  - `courses`: `Array<{ id, label, schedule, room, lecturer, final_score, letter, is_passed, assessed, missing, percent, zone, held, present }>`
  - `assignments`: `Array<{ id, title, class_label, due_at, late }>` (maks 6 tugas aktif belum dikumpulkan)
  - `schedule`: `Array<{ id, class_id, class_label, number, date, topic, schedule, room }>` (maks 6 pertemuan terjadwal mulai hari ini)

---

## 16. System, Settings, Activity Logs, Health & Legacy HTML Pages (`system.py` & `pages.py`)

| Method | URL | Fungsi | Query / Path Params | Request Body | Response (`2xx`) | Auth & Permission | Role | Dependency |
|---|---|---|---|---|---|---|---|---|
| `GET` | `/api/logs` | Daftar jejak audit aktivitas sistem (tidak dapat diubah/dihapus dari web) | `PAGE_QUERY` (`sort`: `id`, default `-id`), `category` (`login\|crud\|import\|export\|automation\|error`), `date` (`YYYY-MM-DD`) | - | `200` `{ data: ActivityLog[], meta }` | Login, `logs.read` | `admin` | - |
| `GET` | `/api/settings` | Mengambil seluruh 18 pengaturan bertipe beserta deskripsi grup/opsi dan daftar kategori nilai huruf (`grade_scales`) | - | - | `200` `{ data: { items: Array<{ key, group, label, value, type, options }>, scales: Array<{ letter, min_score, is_passing }> } }` | Login, `settings.manage` | `admin` | - |
| `PUT` | `/api/settings` | Memperbarui pengaturan sistem (memvalidasi total bobot bawaan `100%` dan `critical <= threshold`; langsung menghitung ulang alert kehadiran bila pengaturan `attendance.*` berubah) | - | JSON: `{ items: Array<{ key: str, value: str }> }` | `200` `{ data: { changed: string[] } }` | Login + CSRF, `settings.manage` | `admin` | - |
| `PUT` | `/api/settings/grade-scales` | Mengganti tabel konversi nilai huruf (kategori terendah wajib `min_score = 0`) dan menghitung ulang huruf/kelulusan pada semester aktif | - | JSON: `{ items: Array<{ letter: str(<=3), min_score: dec(0..100), is_passing: bool }> }` | `200` `{ data: { recalculated: number } }` | Login + CSRF, `settings.manage` | `admin` | - |
| `GET` | `/healthz` | Pemeriksaan kesehatan proses web & koneksi MySQL (`SELECT 1`) | - | - | `200` `{ status: "ok" }` | Public | Semua / Probe | Dipakai oleh `scripts/start.ps1` & reverse proxy healthcheck |
| `GET` | `/`, `/mahasiswa`, `/mahasiswa/<id>`, `/dosen`, `/dosen/<id>`, `/mata-kuliah`, `/kelas`, `/kelas/<id>`, `/tugas`, `/tugas/<id>`, `/nilai`, `/presensi`, `/alert`, `/notifikasi`, `/laporan`, `/otomatisasi`, `/log`, `/pengguna`, `/pengaturan`, `/profil` | **20 Route Halaman HTML Legacy (`pages.bp`):** merender shell `dashboard.html` atau `resource.html` | Path ID sesuai halaman | - | `200` HTML (`302` ke `/login?next=...` bila belum login; `302` ke `/profil` bila `must_change_password`; `403` bila peran tidak punya izin) | Login + Permission halaman | Sesuai `MENU` & dekorator `@page` | Seluruh path URL ini **wajib dipertahankan identik** di React Router karena disimpan sebagai deep-link di database (`notifications.link`) |
