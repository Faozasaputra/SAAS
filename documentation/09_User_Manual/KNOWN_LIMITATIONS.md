# Known Limitations

1. Belum dijalankan di Windows sungguhan. Pengembangan dan pengujian memakai Linux dengan Python 3.12 dan MySQL 8.0.
2. Pengujian browser memakai Chromium. Firefox dan Safari belum diuji.
3. Alarm dan notifikasi browser berhenti saat halaman ditutup.
4. Notifikasi browser memerlukan HTTPS atau alamat localhost.
5. Worker di Task Scheduler berjalan selama pengguna login ke Windows.
6. Tidak ada reset kata sandi lewat email. Administrator membuat kata sandi sementara.
7. Percobaan login dibatasi per akun, bukan per alamat IP.
8. Halaman Nilai memuat maksimal 2.000 baris semester aktif.
9. Log aktivitas dan riwayat otomatisasi tidak dihapus otomatis.
10. Import hanya menambah mahasiswa baru. Data lama tidak diperbarui.
11. Peserta yang masuk di tengah semester tetap dihitung dari semua pertemuan kelas.
12. Dashboard administrator memakai grafik 2D bila ada lebih dari 12 kelas.
13. Foto profil hanya diunggah oleh pemilik akun. Mahasiswa tanpa akun tampil dengan inisial nama.
14. Berkas pengumpulan diperiksa jenis isinya, tetapi tidak dipindai antivirus.
15. Tugas kelompok belum didukung. Setiap mahasiswa mengumpulkan sendiri.
16. Browser yang terbit sebelum 2024 tidak mengenal fungsi warna `light-dark()`, sehingga warnanya tidak tampil benar.
17. Suara peringatan berbunyi setelah pengguna mengeklik halaman satu kali. Ini aturan browser.
