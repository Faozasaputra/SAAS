# Panduan Instalasi

## Kebutuhan

1. Windows 10 atau 11.
2. Python 3.11, 3.12, atau 3.13 dari python.org. Centang Add python.exe to PATH.
3. MySQL 8. MariaDB 10.11 juga lulus pengujian. XAMPP lama membawa MariaDB 10.4 yang belum diuji.
4. Koneksi internet untuk pemasangan pertama.

## Langkah

1. Ekstrak folder SAAS ke lokasi tetap, misalnya `D:\SAAS`.
2. Jalankan layanan MySQL.
3. Klik dua kali `SETUP.bat`.
4. Isi host, port, dan akun MySQL yang bisa membuat database. Pada XAMPP biasanya `root` tanpa kata sandi.
5. Pilih `ya` untuk data contoh, atau `tidak` untuk mulai kosong.
6. Catat kata sandi yang tampil. Bila memulai kosong, buat akun administrator saat ditanya.
7. Klik dua kali `START.bat`.

Pengguna MySQL `saas_user` dibuat otomatis dengan kata sandi acak yang tersimpan di `.env`.

## Memasang manual

```
py -3.12 -m venv .venv
.venv\Scripts\pip install -r requirements.txt
copy .env.example .env
.venv\Scripts\python -m flask --app run db upgrade
.venv\Scripts\python -m flask --app run init-data
.venv\Scripts\python -m flask --app run create-admin
```

Isi `.env` dan buat database sebelum menjalankan `db upgrade`.

## Masalah umum

| Gejala | Tindakan |
|---|---|
| Python tidak ditemukan | Pasang Python 3.12 atau 3.13, lalu buka jendela baru |
| Read page with wrong checksum pada XAMPP | Tabel sistem MariaDB rusak. Salin `C:\xampp\mysql\data`, lalu jalankan `C:\xampp\mysql\bin\mysqlcheck.exe -u root --auto-repair mysql` |
| Can't connect to MySQL server | Nyalakan layanan MySQL dan periksa port |
| Port 5000 sudah dipakai | Ubah `APP_PORT` di `.env` |
| Status Worker mati | Jalankan `scripts\start-worker.ps1` dan baca pesannya |
| Lupa kata sandi data contoh | Buat administrator baru dengan `create-admin`, lalu reset akun lain dari halaman Pengguna |
| Token keamanan tidak berlaku | Muat ulang halaman |
