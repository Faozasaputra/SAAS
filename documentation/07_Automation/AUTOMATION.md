# Automation Documentation

Diagram terkait: SAAS-D09.

## Job

| Kode | Jadwal awal | Hasil |
|---|---|---|
| `attendance_check` | Setiap hari 08.00 | Alert kehadiran |
| `alert_check` | Setiap 15 menit | Alert kehadiran, nilai, dan presensi yang belum diisi |
| `file_import` | Setiap 1 menit | Memproses berkas di `data/masuk` dan membuat laporan PDF dan Excel |
| `assignment_reminder` | Setiap hari 07.00 | Mengingatkan mahasiswa yang belum mengumpulkan tugas dalam 24 jam sebelum batas waktu |
| `email_dispatch` | Setiap 5 menit | Mengirim email baru dan percobaan ulang |
| `daily_report` | Setiap hari 17.00 | PDF di `reports/daily` dan notifikasi administrator |
| `health_check` | Setiap 5 menit | Memeriksa database, disk, dan SMTP |
| `backup` | Setiap hari 23.00 | ZIP di `backups` |

Semua waktu memakai Asia/Jakarta. Ubah jadwal di halaman Otomatisasi. Worker membacanya dalam 10 detik.

## Membaca berkas nilai dan presensi

1. Letakkan berkas `.xlsx` atau `.csv` di `data/masuk`, atau unggah di halaman Otomatisasi, tab Berkas nilai dan presensi.
2. Worker mengenali jenis berkas dari judul kolomnya, lalu memeriksa setiap baris.
3. Baris valid disimpan. Nilai akhir, huruf, status lulus atau gagal, dan batas kehadiran dihitung ulang.
4. Laporan PDF dan Excel dibuat di `data/laporan`. Administrator dan dosen kelas menerima notifikasi.
5. Berkas pindah ke `data/selesai`. Berkas yang tidak bisa dipakai pindah ke `data/gagal`.

Kolom berkas nilai:

| Kode MK | Kelas | NIM | Nama | Tugas | UTS | UAS |
|---|---|---|---|---|---|---|
| INF306 | A | 24010001 | Nanda Utami | 80 | 70 | 90 |

Judul kolom nilai mengikuti nama komponen kelas. Kolom Nama boleh tidak ada. CSV dengan pemisah koma, titik koma, atau tab diterima.

Kolom berkas presensi:

| Kode MK | Kelas | NIM | Pertemuan | Status | Waktu | Keterangan |
|---|---|---|---|---|---|---|
| INF306 | A | 24010001 | 5 | hadir | 08:05 | |

Status berisi hadir, izin, sakit, atau alpa. Kolom Waktu dan Keterangan boleh tidak ada. Berkas yang sama aman diproses ulang karena nilai yang tidak berubah tidak dicatat lagi.

Contoh siap pakai ada di folder `contoh/`: `nilai-INF306-A.csv` dan `presensi-INF306-A.csv`. Keduanya hanya cocok dengan data contoh. Alert kehadiran diperiksa satu kali setelah seluruh baris berkas tersimpan.

Job yang berjalan tanpa pekerjaan hanya menyimpan jejak terakhirnya, sehingga riwayat tidak penuh.

## Mencegah job ganda

1. `GET_LOCK` MySQL mengizinkan satu worker. Kunci lepas otomatis saat proses mati.
2. Setiap jadwal memiliki `run_key` unik, misalnya `backup@2026-12-26 23:00`. Database menolak baris kedua.
3. Worker mengklaim baris antrean dengan UPDATE bersyarat sebelum menjalankannya.
4. Email diklaim per baris selama 5 menit.

Bila worker mati tepat setelah server email menerima pesan tetapi sebelum statusnya tersimpan, email yang sama dapat terkirim dua kali.

## Retry

Job yang gagal dicoba lagi sesuai pengaturan job, awalnya 2 kali dengan jeda 60 detik. Kegagalan terakhir membuat alert Critical untuk administrator. Alert tertutup otomatis saat job berhasil lagi.

Email yang gagal dicoba lagi dengan jeda 5, 10, 20, dan 40 menit. Setelah 5 percobaan, statusnya Failed. Administrator dapat mengirim ulang dari halaman Notifikasi.

## Setelah komputer mati

Saat worker menyala, eksekusi yang terputus ditandai gagal. Job harian yang terlewat pada hari itu dijalankan sebagai susulan. Job dari hari sebelumnya tidak disusulkan.

## Memasang di Task Scheduler

```
powershell -ExecutionPolicy Bypass -File scripts\install-tasks.ps1
```

Tugas bernama SAAS Worker mencoba menyalakan worker setiap 5 menit selama Anda login ke Windows. Hapus dengan `scripts\uninstall-tasks.ps1`.

## Memulihkan backup

1. Tutup web. Hentikan worker, atau jalankan `scripts\uninstall-tasks.ps1`.
2. Jalankan `.venv\Scripts\python scripts\restore_backup.py backups\NAMA_BERKAS.zip`.
3. Nyalakan lagi web dan worker.

## Log

Hasil setiap eksekusi ada di halaman Otomatisasi. Rincian teknis ada di `logs/worker.log`.
