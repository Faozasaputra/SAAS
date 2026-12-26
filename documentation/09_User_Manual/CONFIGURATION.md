# Panduan Konfigurasi

## Berkas .env

| Kunci | Fungsi |
|---|---|
| `SECRET_KEY` | Menandatangani sesi. Diisi otomatis oleh SETUP.bat |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Koneksi MySQL |
| `TEST_DB_NAME` | Database pengujian. Isinya dihapus setiap pytest berjalan |
| `APP_HOST`, `APP_PORT` | Alamat web server |
| `SESSION_COOKIE_SECURE` | Isi `true` bila memakai HTTPS |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_USE_TLS`, `MAIL_FROM` | Server email |
| `DATA_DIR` | Folder foto, tugas, dan berkas masuk. Kosong berarti folder `data` di proyek |
| `DEMO_PASSWORD` | Kata sandi akun contoh. Kosong berarti acak |

Mulai ulang web dan worker setelah mengubah `.env`.

## Mengaktifkan email

Email berstatus Pending sampai `SMTP_HOST` dan `MAIL_FROM` terisi. Gunakan akun SMTP kampus. Untuk Gmail, pakai App Password dengan host `smtp.gmail.com` dan port 587.

Data contoh memakai alamat `example.com`. Jangan hubungkan data contoh ke server email asli karena semua pesannya akan ditolak.

Untuk demo tanpa internet, jalankan `.venv\Scripts\pip install -r requirements-dev.txt`, lalu `.venv\Scripts\python scripts\dev_smtp.py`. Isi `.env`:

```
SMTP_HOST=127.0.0.1
SMTP_PORT=8025
SMTP_USE_TLS=false
MAIL_FROM=saas@example.com
```

Email tersimpan di `instance/outbox` dan tidak keluar dari komputer.

## Pengaturan di aplikasi

Halaman Pengaturan memuat nama institusi, komposisi nilai bawaan untuk kelas baru, kategori nilai, batas kehadiran, jarak indikator kuning, aturan notifikasi, dan jumlah backup. Halaman Otomatisasi memuat jadwal job. Tema, animasi, dan suara diatur setiap pengguna di halaman Profil.
