# Perubahan Versi 3

Tanggal: 26 Desember 2026. Daftar ini dibuat dengan membandingkan isi berkas versi 2 dan versi 3.

## Fitur

| Bagian | Yang berubah |
|---|---|
| Dashboard | Tiga dashboard dengan warna, susunan, dan isi berbeda untuk admin, dosen, dan mahasiswa |
| Login | Gedung universitas 3D siang dan malam, bergerak mengikuti kursor |
| Tugas | Dosen membuat tugas, mahasiswa mengumpulkan teks, tautan, atau berkas, dosen memberi nilai dan feedback |
| Nilai | Komposisi per kelas dengan total wajib 100%, nilai akhir otomatis, riwayat perubahan. Nilai kosong tidak dihitung sebagai nol |
| Baca berkas | Worker membaca CSV dan Excel nilai atau presensi, menghitung hasil, lalu membuat laporan PDF dan Excel |
| Kehadiran | Satu rumus untuk semua halaman. Tepat 75% aman, di bawah 75% diberi peringatan |
| Daftar hadir | Foto, NIM, angkatan, jam datang, keterangan, saringan, export PDF dan Excel |
| Notifikasi | Kategori, baca, batal baca, hapus, hapus massal, suara, dan pengingat tugas |
| Profil | Foto dengan pemotong gambar, NIM, angkatan |
| Tampilan | Tema terang, gelap, dan ikut sistem. Animasi aktif, minimal, atau nonaktif. Pilihan tersimpan per akun |
| Pembaruan | `UPDATE.bat` membackup database lama, lalu memindahkan nilai lama ke struktur baru |

## Berkas baru (35)

| Folder | Berkas |
|---|---|
| `(folder utama)` | UPDATE.bat |
| `application/routes` | assignments.py |
| `application/services` | assignments.py, gradebook.py, storage.py, tabular.py |
| `application/static/images` | campus-day.webp, campus-depth.webp, campus-night.webp |
| `application/static/js/core` | celebrate.js, prefs.js |
| `application/static/js/dashboards` | admin.js, lecturer.js, shared.js, student.js |
| `application/static/js/features` | assignments.js, files.js, grades.js, meetings.js, photo.js, roster.js |
| `application/static/js/pages` | assignment.js, assignments.js |
| `application/static/js/scenes` | campus.js |
| `application/static/js` | theme.js |
| `automation/jobs` | files.py |
| `contoh` | nilai-INF306-A.csv, presensi-INF306-A.csv |
| `database/migrations/versions` | 9fbd34849a62_v3_komponen_nilai_dan_tugas.py |
| `documentation` | CHANGELOG_V3.md |
| `scripts` | update.ps1, update.py |
| `tests` | test_assignments.py, test_files.py, test_profile.py |

## Berkas diubah (105)

| Folder | Berkas |
|---|---|
| `(folder utama)` | .env.example, .gitignore, README.md, requirements.txt |
| `application` | __init__.py, config.py, demo.py, permissions.py |
| `application/models` | __init__.py, academic.py, messaging.py, people.py, system.py |
| `application/repositories` | scope.py, summary.py |
| `application/routes` | __init__.py, academic.py, activity.py, automation.py, communication.py, identity.py, pages.py, people.py, serializers.py, system.py |
| `application/services` | academic.py, accounts.py, alerts.py, attendance.py, automation.py, backup.py, dashboard.py, exporting.py, grading.py, imports.py, notifications.py, reports.py, settings.py |
| `application/static/css` | base.css, components.css, layout.css, pages.css |
| `application/static/js/core` | charts.js, dom.js, form.js, notify.js, ui.js |
| `application/static/js` | login.js, main.js |
| `application/static/js/pages` | alerts.js, attendance.js, automation.js, class.js, classes.js, dashboard.js, grades.js, lecturer.js, lecturers.js, notifications.js, profile.js, reports.js, settings.js, student.js, students.js, users.js |
| `application/static/js/scenes` | bars.js, stage.js |
| `application/templates` | _icons.html, _logo.html, base.html, document.html, login.html |
| `application/utils` | clock.py, validation.py |
| `automation/jobs` | __init__.py, academic.py, reporting.py |
| `automation` | runner.py |
| `documentation` | 00_Project_Overview.md |
| `documentation/01_SRS` | SRS.md |
| `documentation/02_System_Architecture` | API.md, ARCHITECTURE.md |
| `documentation/03_UML` | README.md |
| `documentation/04_DFD` | README.md |
| `documentation/05_ERD` | DATABASE.md, DIAGRAMS.md |
| `documentation/07_Automation` | AUTOMATION.md |
| `documentation/08_Security` | SECURITY.md |
| `documentation/09_User_Manual` | CONFIGURATION.md, DEPLOYMENT.md, INSTALLATION.md, KNOWN_LIMITATIONS.md, USER_MANUAL.md |
| `drawio` | DIAGRAM_INDEX.md, index.csv |
| `drawio/source` | diagrams.py, engine.py |
| `scripts` | generate_docs.py, setup.ps1 |
| `tests` | browser_check.py, conftest.py, test_academic.py, test_access.py, test_automation.py, test_unit.py |

## Berkas dihapus (2)

| Folder | Berkas |
|---|---|
| `application/static/images` | sheets.svg |
| `application/static/js/scenes` | sheets.js |

Seluruh berkas `drawio/editable` dan `drawio/exports` serta isi `reports` dibuat ulang.
