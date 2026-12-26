# Security Documentation

Berkas ini dibuat oleh `scripts/generate_docs.py`. Ubah kodenya, lalu jalankan ulang skrip.

Diagram terkait: SAAS-D10.

## Kontrol

| Risiko | Kontrol | Lokasi |
|---|---|---|
| Pencurian kata sandi | Hash scrypt dengan salt. Kata sandi sementara wajib diganti | `models/people.py` |
| Tebak kata sandi | Kunci akun 15 menit setelah 5 kali gagal. Pesan gagal seragam | `services/accounts.py` |
| Pembajakan sesi | Cookie HttpOnly dan SameSite Lax, sesi baru saat login, sesi lama gugur saat kata sandi berubah | `routes/identity.py`, `config.py` |
| CSRF | Token pada semua POST, PUT, DELETE | Flask-WTF |
| Lompat peran | Izin per endpoint dan cakupan data per query | `utils/api.py`, `repositories/scope.py` |
| SQL injection | SQLAlchemy dengan parameter. Kolom sort memakai daftar tetap | `utils/api.py` |
| XSS | Teks masuk sebagai text node. CSP melarang script inline | `static/js/core/dom.js`, `application/__init__.py` |
| Berkas berbahaya | Jenis dan ukuran diperiksa dari isinya. Foto ditulis ulang. Berkas disimpan di luar folder statis dengan nama acak dan selalu diunduh sebagai lampiran | `services/storage.py`, `services/tabular.py` |
| Formula Excel berbahaya | Teks berawalan =, +, -, @ dinetralkan | `services/exporting.py` |
| Redirect palsu | Parameter next hanya menerima alamat lokal | `routes/pages.py` |
| Kredensial bocor | Semua di .env yang diabaikan Git | `.gitignore` |
| Kehilangan data | Backup harian dengan checksum | `services/backup.py` |

## Matriks hak akses

Dosen dibatasi pada kelas yang diampu. Mahasiswa dibatasi pada datanya sendiri.

| Izin | Keterangan | Administrator | Dosen | Mahasiswa |
|---|---|---|---|---|
| `dashboard.read` | Melihat dashboard sesuai cakupan peran | Ya | Ya | Ya |
| `users.manage` | Mengelola akun dan peran | Ya |  |  |
| `students.read` | Melihat mahasiswa. Dosen: peserta kelasnya. Mahasiswa: diri sendiri | Ya | Ya | Ya |
| `students.list` | Membuka halaman daftar mahasiswa. Dosen: peserta kelasnya | Ya | Ya |  |
| `students.write` | Menambah, mengubah, menghapus mahasiswa | Ya |  |  |
| `students.import` | Import mahasiswa dari Excel | Ya |  |  |
| `students.export` | Export mahasiswa ke Excel | Ya |  |  |
| `lecturers.read` | Melihat data dosen | Ya | Ya |  |
| `lecturers.write` | Menambah, mengubah, menghapus dosen | Ya |  |  |
| `courses.read` | Melihat mata kuliah | Ya | Ya | Ya |
| `courses.write` | Menambah, mengubah, menghapus mata kuliah | Ya |  |  |
| `classes.read` | Melihat kelas. Dosen: kelas yang diampu. Mahasiswa: kelas yang diikuti | Ya | Ya | Ya |
| `classes.write` | Mengelola kelas dan semester | Ya |  |  |
| `enrollments.read` | Melihat peserta kelas sesuai cakupan | Ya | Ya | Ya |
| `enrollments.write` | Mendaftarkan dan mengeluarkan peserta | Ya |  |  |
| `grades.read` | Melihat nilai sesuai cakupan | Ya | Ya | Ya |
| `grades.write` | Mengatur komposisi dan mengisi nilai, termasuk dari berkas. Dosen: kelas yang diampu | Ya | Ya |  |
| `assignments.read` | Melihat tugas sesuai cakupan. Mahasiswa: tugas yang sudah diterbitkan | Ya | Ya | Ya |
| `assignments.write` | Mengelola dan menilai tugas. Dosen: kelas yang diampu | Ya | Ya |  |
| `submissions.write` | Mengumpulkan tugas milik sendiri |  |  | Ya |
| `attendance.read` | Melihat presensi sesuai cakupan | Ya | Ya | Ya |
| `attendance.write` | Mengelola pertemuan dan presensi. Dosen: kelas yang diampu | Ya | Ya |  |
| `alerts.read` | Melihat alert sesuai cakupan | Ya | Ya | Ya |
| `alerts.manage` | Menandai alert diketahui atau selesai sesuai cakupan | Ya | Ya |  |
| `notifications.read` | Membaca dan menghapus notifikasi milik sendiri | Ya | Ya | Ya |
| `notifications.manage` | Memantau pengiriman email dan mengirim ulang | Ya |  |  |
| `profile.manage` | Mengatur foto profil dan preferensi tampilan sendiri | Ya | Ya | Ya |
| `photos.read` | Melihat foto. Dosen: peserta kelasnya. Mahasiswa: diri sendiri dan dosennya | Ya | Ya | Ya |
| `reports.read` | Mengunduh laporan nilai dan presensi sesuai cakupan | Ya | Ya |  |
| `reports.all` | Mengunduh semua jenis laporan | Ya |  |  |
| `automation.manage` | Mengatur dan menjalankan otomatisasi serta memasukkan berkas | Ya |  |  |
| `logs.read` | Melihat log aktivitas | Ya |  |  |
| `settings.manage` | Mengubah pengaturan sistem | Ya |  |  |

## Tanggung jawab operator

1. Pasang HTTPS sebelum aplikasi diakses dari komputer lain.
2. Batasi akses folder `backups`, `data`, dan berkas `.env`.
3. Hapus akun contoh sebelum memakai data asli.
