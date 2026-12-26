# Diagram Index

Berkas ini dibuat oleh `scripts/generate_docs.py`. Ubah kodenya, lalu jalankan ulang skrip.

Sepuluh diagram utama. Berkas yang bisa diedit ada di `editable/`. Ekspor ada di `exports/SVG`, `exports/PNG`, dan `exports/PDF`.

| ID | Nama | Tujuan | Ruang lingkup | Halaman | Berkas | Pemeriksaan |
|---|---|---|---|---|---|---|
| SAAS-D01 | System Context Diagram | Menjelaskan batas sistem SAAS dan pihak yang berkomunikasi dengannya. | aktor, sistem, dan layanan eksternal. Modul internal ada di SAAS-D02. | 1 | [SAAS-D01-System-Context.drawio](editable/SAAS-D01-System-Context.drawio) | Lulus |
| SAAS-D02 | System Architecture Diagram | Menjelaskan lapisan teknis SAAS dan komunikasi antarlapisan. | komponen dan protokol. Penempatan pada komputer ada di SAAS-D08. | 1 | [SAAS-D02-System-Architecture.drawio](editable/SAAS-D02-System-Architecture.drawio) | Lulus |
| SAAS-D03 | UML Use Case Diagram | Menjelaskan fungsi SAAS yang dapat dijalankan setiap aktor. | fungsi utama. Semua use case selain Login memerlukan sesi aktif. | 1 | [SAAS-D03-Use-Case.drawio](editable/SAAS-D03-Use-Case.drawio) | Lulus |
| SAAS-D04 | UML Activity Diagram | Menjelaskan alur bisnis dari login sampai data, laporan, dan notifikasi tersimpan. | tiga peran. Aturan izin per modul ada di SAAS-D10. | 1 | [SAAS-D04-Activity-Diagram.drawio](editable/SAAS-D04-Activity-Diagram.drawio) | Lulus |
| SAAS-D05 | UML Sequence Diagram | Menjelaskan urutan pesan antarkomponen pada empat proses utama. | login, simpan nilai atau presensi, pengiriman notifikasi, dan pembacaan berkas. Kegagalan validasi ada di SAAS-D10. | 1 | [SAAS-D05-Sequence-Diagram.drawio](editable/SAAS-D05-Sequence-Diagram.drawio) | Lulus |
| SAAS-D06 | Physical Entity Relationship Diagram | Menjelaskan struktur 26 tabel MySQL dan hubungannya. | kunci dan kolom penting. Kolom waktu standar dan kolom keterangan ada di DATABASE.md. | 1 | [SAAS-D06-Physical-ERD.drawio](editable/SAAS-D06-Physical-ERD.drawio) | Lulus |
| SAAS-D07 | Data Flow Diagram | Menjelaskan data yang masuk ke SAAS dan keluar dari SAAS. Menjelaskan tujuh proses SAAS dan data yang berpindah di antaranya. | SAAS sebagai satu proses. Rinciannya ada di halaman 2. aliran data. Jadwal otomatisasi ada di SAAS-D09, log aktivitas ada di SAAS-D10. | 2 | [SAAS-D07-Data-Flow-Diagram.drawio](editable/SAAS-D07-Data-Flow-Diagram.drawio) | Lulus |
| SAAS-D08 | UML Deployment Diagram | Menjelaskan penempatan proses SAAS pada komputer Windows dan jalur komunikasinya. | satu server Windows. Aturan bisnis dan antarmuka tidak ditampilkan. | 1 | [SAAS-D08-Deployment-Diagram.drawio](editable/SAAS-D08-Deployment-Diagram.drawio) | Lulus |
| SAAS-D09 | Automation Workflow Diagram | Menjelaskan satu siklus job otomatis dari jadwal, pelaksanaan, sampai percobaan ulang. | delapan job worker. Administrator dapat mengubah jadwal di halaman Otomatisasi. | 1 | [SAAS-D09-Automation-Workflow.drawio](editable/SAAS-D09-Automation-Workflow.drawio) | Lulus |
| SAAS-D10 | Security and Role-Based Access Control Diagram | Menjelaskan pemeriksaan identitas dan izin sebelum data dibaca atau diubah. | login, setiap permintaan API, dan matriks hak akses. Urutan mengikuti kode. | 1 | [SAAS-D10-Security-RBAC.drawio](editable/SAAS-D10-Security-RBAC.drawio) | Lulus |

## Cara pemeriksaan

1. Logika: tabel, tipe data, dan hak akses dibaca dari kode. Aliran luar DFD Level 0 dan Level 1 dibandingkan otomatis.
2. Notasi: UML untuk D03, D04, D05, dan D08. Crow's Foot untuk D06. Gane-Sarson untuk D07.
3. Visual: skrip memeriksa teks keluar simbol, simbol bertumpuk, konektor menembus simbol, konektor berimpit, dan label tertutup. Hasil ekspor juga dilihat satu per satu.
4. Berkas: setiap berkas dibuka dan diekspor oleh draw.io Desktop.

Bangun ulang dengan `python drawio/source/build.py --export`.
