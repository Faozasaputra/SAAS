# Project Overview

SAAS memusatkan data akademik dan mengotomatiskan pemantauannya. Dosen mengelola tugas, nilai, dan presensi, atau menyerahkan berkas Excel kepada worker. Sistem menghitung hasilnya, menemukan mahasiswa berisiko, lalu memberi tahu pihak terkait.

## Hasil audit awal

Tidak ada kode proyek sebelumnya yang dilampirkan, sehingga proyek ini dibangun dari awal. Jika Anda memiliki versi lama, simpan di folder terpisah. Database proyek ini bernama `saas_db`. Pastikan nama itu belum dipakai proyek lain.

## Keputusan teknis

| Keputusan | Alasan |
|---|---|
| Lima tabel ditambahkan: `semesters`, `classes`, `grade_scales`, `activity_logs`, `worker_heartbeats` | Pengelolaan kelas dan semester, kategori nilai yang dapat diatur, log aktivitas, dan status worker memerlukan tempat simpan sendiri |
| Komposisi nilai disimpan per kelas di `grade_components` | Setiap dosen menentukan komponen dan bobotnya sendiri. Kelas baru memulai dari 20/40/40 |
| Bobot tugas berupa poin persen terhadap nilai akhir | Contoh Tugas P1 10%, P2 15%, P3 15% di dalam komponen Tugas 40% terbaca langsung tanpa hitungan tambahan |
| Komponen yang memiliki tugas tidak bisa diketik manual | Mencegah nilai tugas terhitung dua kali |
| Kolom tugas, UTS, dan UAS di tabel `grades` dipindah ke `component_scores` | Satu tempat simpan untuk semua komposisi. Migrasi memindahkan data lama |
| Foto dan berkas disimpan di folder `data`, bukan di database atau folder statis | Setiap unduhan melewati pemeriksaan izin |
| Gambar gedung dirender sebagai gambar dengan peta kedalaman | Efek 3D halus tanpa memuat Three.js di halaman login |
| Dosen pengampu melekat pada kelas, bukan mata kuliah | Satu mata kuliah bisa memiliki beberapa kelas dengan dosen berbeda |
| Bootstrap dan GSAP tidak dipakai | CSS Grid, transisi CSS, dan Three.js sudah memenuhi kebutuhan |
| Waktu disimpan dalam WIB tanpa offset | Sistem melayani satu kampus dalam satu zona waktu |
| Email baru dan percobaan ulang memakai satu job `email_dispatch` | Keduanya memakai antrean dan aturan klaim yang sama |
| Backup ditulis Python, bukan mysqldump | Berjalan di semua instalasi Windows tanpa program tambahan |

## Peta dokumentasi

| Dokumen | Lokasi |
|---|---|
| SRS | `01_SRS/SRS.md` |
| Arsitektur dan API | `02_System_Architecture/` |
| UML, DFD, ERD, proses bisnis | `03_UML/`, `04_DFD/`, `05_ERD/`, `06_Business_Process/` |
| Otomatisasi | `07_Automation/AUTOMATION.md` |
| Keamanan | `08_Security/SECURITY.md` |
| Instalasi, konfigurasi, manual, deployment, keterbatasan | `09_User_Manual/` |
| Hasil pengujian | `../reports/TEST_REPORT.md` |
