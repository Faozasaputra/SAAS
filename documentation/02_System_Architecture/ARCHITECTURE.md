# System Architecture

Diagram terkait: SAAS-D01, SAAS-D02, SAAS-D05, SAAS-D08.

## Komponen

| Komponen | Lokasi | Tanggung jawab |
|---|---|---|
| Frontend | `application/templates`, `application/static` | Menampilkan data dari REST API |
| Autentikasi | `services/accounts.py`, `routes/identity.py` | Login, sesi, penguncian |
| REST API | `routes/`, `utils/api.py` | Izin, validasi, transaksi, format respons |
| Business logic | `services/` | Seluruh aturan bisnis |
| Akses data | `repositories/`, `models/` | Cakupan data per peran, query agregat, skema |
| Worker dan scheduler | `automation/` | Jadwal, antrean, retry, delapan job |
| Email | `services/mailer.py` | SMTP |
| Notifikasi browser | `static/js/core/notify.js` | Polling, alarm suara, Notification API |
| Komposisi dan nilai | `services/grading.py` | Komponen, nilai akhir, riwayat |
| Tugas | `services/assignments.py` | Tugas, pengumpulan, penilaian, pengingat |
| Berkas nilai dan presensi | `services/gradebook.py`, `services/tabular.py` | Membaca Excel dan CSV, menyimpan, membuat laporan |
| Berkas pengguna | `services/storage.py` | Foto, pengumpulan, dan folder data |
| Preferensi tampilan | `static/js/core/prefs.js`, `static/css/base.css` | Tema, animasi, suara |
| Laporan | `services/reports.py`, `services/exporting.py` | PDF dan Excel |
| Logging | `services/audit.py`, `logs/` | Log aktivitas dan log teknis |

## Request flow

1. Browser mengirim permintaan dengan cookie sesi dan header `X-CSRFToken`.
2. Flask memeriksa CSRF.
3. Decorator `endpoint` memeriksa sesi, izin peran, lalu skema input.
4. Route mengambil data dalam cakupan pengguna melalui `repositories/scope.py`.
5. Service menjalankan aturan bisnis dan mencatat audit.
6. Decorator melakukan satu commit untuk semua perubahan.

## Response flow

Respons sukses berbentuk `{"data": ..., "meta": ...}`. Respons gagal berbentuk `{"error": {"code", "message", "fields"}}`. Kesalahan membatalkan transaksi. Kesalahan tak terduga menjawab 500 tanpa rincian teknis. Rinciannya ada di `logs/web.log`.

## Background processing

Web dan worker adalah dua proses. Keduanya hanya bertukar informasi lewat tabel `automation_jobs`, `automation_logs`, dan `worker_heartbeats`. Menambah thread atau proses web tidak menambah jumlah scheduler.

## Integrasi luar

| Integrasi | Protokol | Bila gagal |
|---|---|---|
| MySQL | TCP 3306 | Web menjawab 500. Worker berhenti dan dinyalakan lagi oleh Task Scheduler |
| SMTP | SMTP dengan STARTTLS | Email berstatus Retrying, lalu Failed setelah 5 percobaan |
| Task Scheduler | Menjalankan proses | Worker dapat dinyalakan manual lewat `scripts\start-worker.ps1` |

## Folder data

| Folder | Isi |
|---|---|
| `data/foto` | Foto profil. Selalu ditulis ulang sebagai JPEG 512 x 512 tanpa metadata |
| `data/pengumpulan` | Berkas tugas, satu folder per tugas |
| `data/masuk` | Berkas nilai atau presensi yang menunggu worker |
| `data/selesai`, `data/gagal` | Berkas masuk yang sudah diproses |
| `data/laporan` | Laporan hasil pemrosesan berkas |

Berkas dihapus hanya setelah transaksi database berhasil. Bila transaksi batal, berkas baru dibuang. Folder foto dan pengumpulan ikut dalam backup harian.

## Tampilan per peran

Setiap warna ditulis satu kali dengan `light-dark()` di `static/css/base.css`. Atribut `data-role`, `data-theme`, dan `data-motion` pada elemen html menentukan palet, tema, dan tingkat animasi. Susunan dashboard ada di `static/js/dashboards/`, satu berkas per peran.

Preferensi disimpan di tabel `user_preferences`. Animasi awal dosen adalah minimal, peran lain aktif. Reduce Motion di sistem operasi selalu mematikan animasi.

## Efek 3D

Three.js dimuat hanya di dashboard administrator, setelah area scene terlihat. Pixel ratio dibatasi 1,5. Balok bergerak pada 30 gambar per detik dan berhenti saat animasi dijeda, saat scene di luar layar, dan saat tab tersembunyi. Bila WebGL2 tidak ada, dashboard menampilkan grafik batang 2D dengan data yang sama.

Halaman login memakai gambar gedung yang dirender khusus untuk proyek ini. Shader kecil menggeser gambar menurut peta kedalaman saat kursor bergerak. Tanpa WebGL, gambar tetap tampil biasa.
