# Software Requirements Specification

## 1. Latar belakang

Data mahasiswa, nilai, dan presensi sering tersebar di beberapa berkas Excel. Rekap dikerjakan manual, sehingga mahasiswa dengan kehadiran rendah terlambat diketahui.

## 2. Permasalahan

1. Data akademik tidak terpusat.
2. Perhitungan nilai dan kehadiran rawan salah.
3. Peringatan kehadiran bergantung pada ketelitian perorangan.
4. Tidak ada catatan siapa mengubah apa.

## 3. Tujuan

1. Menyimpan data akademik dalam satu database.
2. Menghitung nilai akhir dan kehadiran secara konsisten.
3. Mendeteksi risiko dan mengirim notifikasi secara otomatis.
4. Menyediakan laporan dan jejak audit.

## 4. Ruang lingkup

Termasuk: akun, mahasiswa, dosen, mata kuliah, semester, kelas, pendaftaran, komposisi nilai, tugas, nilai, presensi, berkas nilai dan presensi, alert, notifikasi, laporan, otomatisasi, profil, preferensi tampilan, log, pengaturan.

Tidak termasuk: pembayaran, pengisian KRS mandiri, integrasi dengan sistem informasi kampus, aplikasi mobile native.

## 5. Functional requirements

| Kode | Kebutuhan |
|---|---|
| FR-01 | Pengguna masuk dan keluar. Akun terkunci 15 menit setelah 5 kali gagal |
| FR-02 | Administrator mengelola pengguna, peran, dan kata sandi sementara |
| FR-03 | Dashboard menampilkan ringkasan sesuai peran dari data aktual |
| FR-04 | Administrator mengelola mahasiswa, termasuk pencarian, filter, import, dan export Excel |
| FR-05 | Administrator mengelola dosen |
| FR-06 | Administrator mengelola mata kuliah, semester, kelas, dan pendaftaran |
| FR-07 | Dosen menentukan komposisi nilai kelasnya dan mengisi nilai. Sistem menghitung nilai akhir, huruf, dan status lulus atau gagal |
| FR-08 | Dosen mengelola pertemuan dan presensi. Sistem menghitung persentase kehadiran |
| FR-09 | Sistem membuat, menggabungkan, menaikkan prioritas, dan menutup alert |
| FR-10 | Sistem mengirim notifikasi in-app dan email dengan percobaan ulang |
| FR-11 | Pengguna mengunduh laporan PDF dan Excel sesuai izin |
| FR-12 | Administrator mengatur jadwal, menjalankan job manual, dan melihat riwayat |
| FR-13 | Sistem mencatat login, perubahan data, import, export, otomatisasi, dan error |
| FR-14 | Administrator mengubah pengaturan aplikasi, nilai, presensi, dan notifikasi |
| FR-15 | Sistem membaca nilai dan presensi dari berkas Excel atau CSV, memprosesnya, dan membuat laporan secara otomatis |
| FR-16 | Dosen membuat tugas per pertemuan dengan bobot, jenis, batas waktu, dan status. Dosen memberi nilai dan feedback |
| FR-17 | Mahasiswa mengumpulkan jawaban, tautan, atau berkas, dan melihat nilai serta feedback miliknya |
| FR-18 | Sistem menyimpan riwayat setiap perubahan nilai beserta pengubahnya |
| FR-19 | Dosen melihat daftar hadir dengan foto, NIM, angkatan, status, waktu, dan keterangan, lalu mengekspornya |
| FR-20 | Pengguna mencari, menyaring, menandai, dan menghapus notifikasi miliknya |
| FR-21 | Pengguna mengatur foto profil, tema, animasi, suara, dan notifikasi browser |

## 6. Non-functional requirements

| Kode | Kebutuhan | Ukuran |
|---|---|---|
| NFR-01 | Performa | Respons API utama di bawah 1 detik pada data contoh |
| NFR-02 | Responsif | Tanpa overflow pada lebar 360 sampai 1920 px |
| NFR-03 | Aksesibilitas | Navigasi keyboard, label form, reduced motion |
| NFR-04 | Keandalan | Satu jadwal hanya dieksekusi satu kali |
| NFR-05 | Pemulihan | Backup harian dengan checksum dan skrip pemulihan |
| NFR-06 | Kemudahan rawat | Aturan bisnis terpisah dari route dan teruji |

## 7. User roles dan matriks hak akses

| Peran | Cakupan |
|---|---|
| Administrator | Seluruh data dan pengaturan |
| Dosen | Kelas yang diampu beserta pesertanya |
| Mahasiswa | Data dirinya sendiri |

Matriks lengkap per izin ada di `08_Security/SECURITY.md` dan diagram SAAS-D10. Sumbernya `application/permissions.py`.

## 8. Business rules

| Kode | Aturan |
|---|---|
| BR-01 | Nilai akhir = jumlah (nilai komponen x bobot komponen). Total bobot satu kelas harus 100%. Kelas baru memakai tugas 20%, UTS 40%, UAS 40% |
| BR-02 | Nilai akhir kosong sampai semua komponen lengkap. Nilai yang belum ada tidak dianggap nol. Pembulatan dua desimal, setengah ke atas |
| BR-03 | Kategori awal A 85, B 70, C 56, D 45, E 0. A sampai C lulus. Kategori ini contoh, bukan aturan resmi universitas |
| BR-04 | Perubahan komposisi menghitung ulang kelas itu. Perubahan kategori huruf berlaku pada semester aktif saja |
| BR-05 | Kehadiran = jumlah hadir / jumlah pertemuan yang sudah berlangsung x 100%. Pertemuan mendatang dan yang batal tidak dihitung. Pembulatan hanya saat ditampilkan |
| BR-06 | Pertemuan berstatus berlangsung setelah presensinya disimpan. Peserta tanpa catatan dihitung tidak hadir |
| BR-07 | Izin dan sakit tidak dihitung hadir, kecuali pengaturan mengubahnya |
| BR-08 | Kehadiran di bawah 75% menghasilkan Warning. Di bawah 50% menghasilkan Critical. Tepat 75% memenuhi batas. Indikator kuning tampil pada 75% sampai di bawah 80% |
| BR-09 | Satu kondisi hanya memiliki satu alert terbuka |
| BR-10 | Alert yang diselesaikan manual tidak dibuat lagi selama 24 jam, kecuali prioritasnya naik |
| BR-11 | Alert tertutup otomatis saat kondisi pulih, lalu dicatat sebagai Recovery |
| BR-12 | Mahasiswa hanya boleh mengambil satu kelas untuk mata kuliah yang sama dalam satu semester |
| BR-13 | Pendaftaran tidak boleh melebihi kapasitas dan hanya untuk mahasiswa aktif |
| BR-14 | Data dengan riwayat akademik tidak dapat dihapus. Statusnya diubah menjadi nonaktif |
| BR-15 | Selalu ada satu semester aktif dan minimal satu administrator aktif |
| BR-16 | Komponen yang memiliki tugas dihitung dari tugasnya: jumlah (nilai tugas x bobot tugas). Komponen ini lengkap bila total bobot tugas sama dengan bobot komponen dan semuanya sudah dinilai |
| BR-17 | Komponen yang sudah berisi nilai manual tidak bisa ditambah tugas, dan sebaliknya |
| BR-18 | Pengumpulan terkunci setelah dinilai. Pengumpulan setelah batas waktu ditandai terlambat atau ditolak sesuai pengaturan tugas |
| BR-19 | Baris bermasalah di berkas dilewati dan ditulis di laporan. Sel nilai yang kosong berarti belum dinilai |
| BR-20 | Semester tempuh dihitung dari angkatan dengan anggapan mahasiswa masuk pada semester ganjil. Angkatan selalu berasal dari data mahasiswa |

## 9. System constraints

1. Server berjalan di Windows dengan MySQL di komputer yang sama atau jaringan lokal.
2. Hanya satu worker aktif untuk setiap database.
3. Alarm browser hanya bekerja selama halaman SAAS terbuka.
4. Email memerlukan akun SMTP milik institusi.

## 10. Technology requirements

Python 3.11 sampai 3.13, MySQL 8 atau MariaDB 10.11, browser yang mendukung ES modules dan fungsi CSS light-dark() (Chrome 123, Firefox 120, Safari 17.5, atau lebih baru). WebGL2 bersifat opsional.

## 11. Security requirements

Hash kata sandi, RBAC, CSRF, validasi server, query berparameter, CSP, sesi HttpOnly, validasi berkas unggahan, kredensial di environment, audit log, dan backup.

## 12. Acceptance criteria

| No | Kriteria | Status | Bukti |
|---|---|---|---|
| 1 | Berjalan pada Windows | Belum diuji di Windows | Skrip lolos pemeriksaan sintaks PowerShell. Jalankan SETUP.bat untuk memastikan |
| 2 | Backend Flask berfungsi | Terpenuhi | pytest |
| 3 | MySQL terhubung | Terpenuhi | Seluruh pytest memakai MySQL 8.0 |
| 4 | Autentikasi dan RBAC | Terpenuhi | `tests/test_access.py` |
| 5 | Modul dapat digunakan | Terpenuhi | `tests/browser_check.py` |
| 6 | Data tersimpan dan terbaca | Terpenuhi | `tests/test_academic.py` |
| 7 | Nilai sesuai konfigurasi | Terpenuhi | `test_nilai_*` |
| 8 | Presensi dan alert sesuai aturan | Terpenuhi | `test_presensi_*`, `test_alert_*` |
| 9 | Notifikasi memiliki status dan riwayat | Terpenuhi | `test_email_*` |
| 10 | Worker berjalan terpisah | Terpenuhi | `test_proses_worker_berjalan_terpisah` |
| 11 | Scheduler tanpa job duplikat | Terpenuhi | `test_jadwal_sama_hanya_dijalankan_sekali` |
| 12 | Laporan dapat diekspor | Terpenuhi | `test_semua_laporan_bisa_dibuka` |
| 13 | Dashboard memakai data aktual | Terpenuhi | `test_dashboard_memakai_data_aktual` |
| 14 | Antarmuka responsif | Terpenuhi di Chromium | 9 ukuran layar |
| 21 | Membaca nilai dari berkas dan membuat laporan otomatis | Terpenuhi | `tests/test_files.py` dan uji browser dengan worker |
| 22 | Komposisi dan tugas berbeda per kelas | Terpenuhi | `tests/test_assignments.py` |
| 23 | Tema, animasi, suara, foto, dan notifikasi tersimpan di database | Terpenuhi | `tests/test_profile.py` |
| 15 | Fallback Three.js | Terpenuhi | Uji tanpa WebGL |
| 16 | Diagram dapat diedit | Terpenuhi | 10 berkas .drawio dibuka dan diekspor draw.io Desktop |
| 17 | Diagram sesuai implementasi | Terpenuhi | ERD dan matriks izin dibaca dari kode. Keseimbangan DFD diperiksa otomatis |
| 18 | Pengujian memiliki bukti | Terpenuhi | `reports/` |
| 19 | Dokumentasi instalasi dan pemeliharaan | Terpenuhi | Instalasi bersih diuji di Linux |
| 20 | Tidak ada klaim tanpa pengujian | Terpenuhi | Bagian NOT TESTED di laporan pengujian |
