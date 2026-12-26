# Deployment Guide

## Satu komputer

`START.bat` cukup untuk demo dan pemakaian sendiri. Web server Waitress hanya menerima koneksi dari komputer itu.

## Jaringan lokal

1. Pasang HTTPS di depan Waitress, misalnya dengan IIS atau Caddy sebagai reverse proxy.
2. Biarkan `APP_HOST=127.0.0.1` agar hanya proxy yang mengakses Waitress.
3. Isi `SESSION_COOKIE_SECURE=true`.
4. Jalankan `scripts\install-tasks.ps1` untuk worker.

Tanpa HTTPS, kata sandi terkirim sebagai teks biasa di jaringan. Alamat IP di log aktivitas menampilkan alamat proxy.

## Sebelum dipakai

1. Pakai database tanpa data contoh.
2. Sesuaikan kategori nilai dengan pedoman akademik.
3. Isi dan uji SMTP.
4. Jalankan job Backup dan coba pemulihan di database lain.
5. Batasi akses folder `backups` dan `data`, karena berisi hash kata sandi, foto, dan tugas mahasiswa. Salin backup ke perangkat lain.

## Memperbarui versi

1. Hentikan web dan worker.
2. Salin berkas versi baru ke folder lama. Pertahankan `.env`, `.venv`, `data`, `backups`, dan `reports`.
3. Jalankan `UPDATE.bat`. Skrip memasang dependensi, menyalin database ke `backups/sebelum-pembaruan-....sql`, lalu menjalankan migrasi.
4. Nyalakan lagi web dan worker.

Bila hasilnya tidak sesuai, pulihkan salinan `.sql` lewat phpMyAdmin atau perintah `mysql`, lalu pakai lagi berkas versi lama.

Skrip berhenti bila web atau worker masih berjalan. Migrasi aman diulang bila terputus, dan kolom nilai lama baru dihapus setelah semua nilainya terbukti pindah.
