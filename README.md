# Smart Academic Automation System (SAAS)

Aplikasi web untuk mengelola mahasiswa, dosen, kelas, tugas, nilai, dan presensi. Worker terpisah membaca berkas nilai dan presensi, menghitung nilai akhir, memeriksa kehadiran, membuat alert, mengirim email, menyusun laporan, dan mencadangkan database.

Stack: Python 3.11 sampai 3.13, Flask, MySQL, SQLAlchemy, APScheduler, Chart.js, Three.js.

## Mulai cepat di Windows

1. Pasang Python 3.12 atau 3.13 dan MySQL 8. MariaDB 10.11 juga lulus pengujian.
2. Jalankan layanan MySQL.
3. Klik dua kali `SETUP.bat`. Skrip memasang dependensi, membuat database, dan menawarkan data contoh.
4. Catat kata sandi data contoh yang tampil di layar.
5. Klik dua kali `START.bat`. Browser terbuka di http://127.0.0.1:5000.

## Memperbarui dari versi sebelumnya

1. Tutup jendela web dan worker.
2. Salin isi versi baru ke folder SAAS yang lama. Berkas `.env` dan folder `.venv` tetap dipakai.
3. Klik dua kali `UPDATE.bat`. Skrip menyalin database lama ke folder `backups`, lalu memperbarui skemanya.
4. Klik dua kali `START.bat`.

## Akun data contoh

Akun data contoh: `admin.demo` (administrator), `0510018801` (dosen), `24010001` (mahasiswa).

## Struktur

| Folder | Isi |
|---|---|
| `application/` | Aplikasi Flask: routes, services, repositories, models, templates, static |
| `automation/` | Worker, scheduler, dan delapan job |
| `database/migrations/` | Skema database (Alembic) |
| `tests/` | 148 pengujian pytest dan pengujian browser |
| `documentation/` | SRS, arsitektur, API, database, keamanan, panduan |
| `drawio/` | 10 diagram utama (SAAS-D01 sampai SAAS-D10), ekspor SVG, PNG, PDF, dan indeks |
| `reports/` | Laporan pengujian dan laporan harian |
| `data/` | Foto, pengumpulan tugas, berkas masuk, dan laporannya. Dibuat saat aplikasi berjalan |
| `contoh/` | Berkas nilai dan presensi untuk mencoba pembacaan otomatis dengan data contoh |
| `scripts/` | Setup, pembaruan, Task Scheduler, pemulihan backup, pembuat dokumentasi |

Struktur ini menggabungkan Bagian 12 dan Bagian 17 pada spesifikasi. Paket Flask bernama `application`, dan konfigurasi hanya ada di `application/config.py`.

## Perintah penting

| Keperluan | Perintah |
|---|---|
| Menjalankan web dan worker | `START.bat` |
| Memperbarui versi | `UPDATE.bat` |
| Memasang worker di Task Scheduler | `powershell -ExecutionPolicy Bypass -File scripts\install-tasks.ps1` |
| Membuat administrator | `.venv\Scripts\python -m flask --app run create-admin` |
| Pengujian | `.venv\Scripts\python -m pytest` |

Mulai membaca dari [Project Overview](documentation/00_Project_Overview.md) dan [Panduan Instalasi](documentation/09_User_Manual/INSTALLATION.md).
