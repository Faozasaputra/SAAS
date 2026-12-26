"""Sumber tunggal matriks hak akses (RBAC)."""
ADMIN, LECTURER, STUDENT = "admin", "dosen", "mahasiswa"
ROLES = (ADMIN, LECTURER, STUDENT)
ALL = (ADMIN, LECTURER, STUDENT)
STAFF = (ADMIN, LECTURER)
ONLY_ADMIN = (ADMIN,)

# izin: (peran, keterangan)
PERMISSIONS = {
    "dashboard.read": (ALL, "Melihat dashboard sesuai cakupan peran"),
    "users.manage": (ONLY_ADMIN, "Mengelola akun dan peran"),
    "students.read": (ALL, "Melihat mahasiswa. Dosen: peserta kelasnya. Mahasiswa: diri sendiri"),
    "students.list": (STAFF, "Membuka halaman daftar mahasiswa. Dosen: peserta kelasnya"),
    "students.write": (ONLY_ADMIN, "Menambah, mengubah, menghapus mahasiswa"),
    "students.import": (ONLY_ADMIN, "Import mahasiswa dari Excel"),
    "students.export": (ONLY_ADMIN, "Export mahasiswa ke Excel"),
    "lecturers.read": (STAFF, "Melihat data dosen"),
    "lecturers.write": (ONLY_ADMIN, "Menambah, mengubah, menghapus dosen"),
    "courses.read": (ALL, "Melihat mata kuliah"),
    "courses.write": (ONLY_ADMIN, "Menambah, mengubah, menghapus mata kuliah"),
    "classes.read": (ALL, "Melihat kelas. Dosen: kelas yang diampu. Mahasiswa: kelas yang diikuti"),
    "classes.write": (ONLY_ADMIN, "Mengelola kelas dan semester"),
    "enrollments.read": (ALL, "Melihat peserta kelas sesuai cakupan"),
    "enrollments.write": (ONLY_ADMIN, "Mendaftarkan dan mengeluarkan peserta"),
    "grades.read": (ALL, "Melihat nilai sesuai cakupan"),
    "grades.write": (STAFF, "Mengatur komposisi dan mengisi nilai, termasuk dari berkas. Dosen: kelas yang diampu"),
    "assignments.read": (ALL, "Melihat tugas sesuai cakupan. Mahasiswa: tugas yang sudah diterbitkan"),
    "assignments.write": (STAFF, "Mengelola dan menilai tugas. Dosen: kelas yang diampu"),
    "submissions.write": ((STUDENT,), "Mengumpulkan tugas milik sendiri"),
    "attendance.read": (ALL, "Melihat presensi sesuai cakupan"),
    "attendance.write": (STAFF, "Mengelola pertemuan dan presensi. Dosen: kelas yang diampu"),
    "alerts.read": (ALL, "Melihat alert sesuai cakupan"),
    "alerts.manage": (STAFF, "Menandai alert diketahui atau selesai sesuai cakupan"),
    "notifications.read": (ALL, "Membaca dan menghapus notifikasi milik sendiri"),
    "notifications.manage": (ONLY_ADMIN, "Memantau pengiriman email dan mengirim ulang"),
    "profile.manage": (ALL, "Mengatur foto profil dan preferensi tampilan sendiri"),
    "photos.read": (ALL, "Melihat foto. Dosen: peserta kelasnya. Mahasiswa: diri sendiri dan dosennya"),
    "reports.read": (STAFF, "Mengunduh laporan nilai dan presensi sesuai cakupan"),
    "reports.all": (ONLY_ADMIN, "Mengunduh semua jenis laporan"),
    "automation.manage": (ONLY_ADMIN, "Mengatur dan menjalankan otomatisasi serta memasukkan berkas"),
    "logs.read": (ONLY_ADMIN, "Melihat log aktivitas"),
    "settings.manage": (ONLY_ADMIN, "Mengubah pengaturan sistem"),
}


def can(user, permission):
    return bool(user and user.is_authenticated and user.role in PERMISSIONS[permission][0])


def permissions_of(role):
    return sorted(name for name, (roles, _) in PERMISSIONS.items() if role in roles)
