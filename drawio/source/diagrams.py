"""Sepuluh diagram utama SAAS. ERD dan matriks hak akses dibaca langsung dari kode aplikasi."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from sqlalchemy.dialects import mysql  # noqa: E402

from application import models  # noqa: E402,F401
from application.extensions import db  # noqa: E402
from application.permissions import PERMISSIONS  # noqa: E402
from engine import MUTED, Diagram  # noqa: E402
from sequence import Section  # noqa: E402

KINDS = {"p": ("proc", None), "d": ("plain", "dec"), "m": ("plain", "merge"), "db": ("data", "store"), "x": ("ext", None), "i": ("infra", None), "s": ("infra", "end"), "a": ("ext", "actor"),
         "u": ("plain", "usecase"), "act": ("proc", "state"), "cube": ("ext", "cube"), "init": ("ext", "initial"), "fin": ("ext", "final")}


def fill(d, nodes="", edges=""):
    """nodes: kunci | kolom,baris | jenis [LEBARxTINGGI] | teks. edges: a > b : label. Tanda ~ berarti garis putus-putus."""
    for line in filter(None, map(str.strip, nodes.strip().split("\n"))):
        key, place, kind, text = (part.strip() for part in line.split("|", 3))
        kind, _, size = kind.partition(" ")
        span, kind = kind.endswith("!"), kind.rstrip("!")
        col, row = map(float, place.split(","))
        color, shape = KINDS[kind]
        w, h = (list(map(int, size.split("x"))) + [None])[:2] if size else (None, None)
        d.n(key, col, row, text.replace("\\n", "\n"), color, shape, w=w, h=h, span=span)
    for line in filter(None, map(str.strip, edges.strip().split("\n"))):
        path, _, label = line.partition(" : ")
        dashed = "~" in path
        keys = [key.strip() for key in path.replace("~", ">").split(">")]
        for index, (a, b) in enumerate(zip(keys, keys[1:])):
            d.e(a.lstrip("<"), b, label.replace("\\n", "\n") if index == 0 else "", dashed, start="block" if a.startswith("<") else "none")
    return d


# D01 ----------------------------------------------------------------------------------------------
def context():
    d = Diagram("SAAS-D01", "System Context Diagram", "Menjelaskan batas sistem SAAS dan pihak yang berkomunikasi dengannya.", "aktor, sistem, dan layanan eksternal. Modul internal ada di SAAS-D02.",
                "SRS, application/config.py", cw=390, rh=140, left=-70, legend=(("ext/actor", "Aktor"), ("proc", "Sistem yang dijelaskan"), ("infra", "Layanan eksternal"), ("line", "Pihak yang memulai komunikasi")))
    return [fill(d, """
admin|0,0|a|Administrator
dosen|0,1.5|a|Dosen
mhs|0,3|a|Mahasiswa
saas|1,1.5|p 240x500|Smart Academic Automation System
db|2,0|i 200x70|MySQL Database\\npenyimpanan data
mail|2,1|i 200x70|Email Service\\nserver SMTP
bn|2,2|i 200x70|Browser Notification\\nAPI milik browser
file|2,3|i 200x70|Berkas Excel atau CSV\\nnilai dan presensi
""", """
admin > saas : mengelola data dan sistem
dosen > saas : mengelola nilai,\\npresensi, dan tugas
mhs > saas : mengumpulkan tugas,\\nmelihat nilai dan kehadiran
saas > db : membaca dan menyimpan
saas > mail : mengirim email alert
saas > bn : menampilkan alarm
saas > file : membaca otomatis
""")]


# D02 ----------------------------------------------------------------------------------------------
def architecture():
    d = Diagram("SAAS-D02", "System Architecture Diagram", "Menjelaskan lapisan teknis SAAS dan komunikasi antarlapisan.", "komponen dan protokol. Penempatan pada komputer ada di SAAS-D08.",
                "application/, automation/", cw=240, rh=110, legend=(("proc", "Komponen SAAS"), ("infra", "Komponen pihak ketiga"), ("data/store", "Database"), ("line", "Arah permintaan"), ("line:dashed=1;", "Kendali proses")))
    d.frame(0, 0, 5, 1.2, "Presentation Layer").frame(0, 1.45, 3.1, 2.35, "Flask Backend (proses web)").frame(3.3, 1.45, 1.7, 2.35, "Automation (proses worker)")
    d.frame(0, 4.05, 5, 1.2, "Business Logic Services, dipakai proses web dan worker").frame(0, 5.5, 5, 1.2, "Data Layer").frame(5.35, 0, 1.1, 6.7, "External Services")
    fill(d, """
three|0.4,.1|p 200|Scene Three.js\\npengganti: grafik 2D
fe|2,.1|p 260|Frontend Application\\nHTML, CSS, JavaScript, Chart.js
auth|2,1.65|p 260|Authentication and Authorization\\nsesi, CSRF, RBAC
page|0.4,2.75|p 200|Halaman Flask\\ntemplate Jinja
api|2,2.75|p 260|REST API\\nvalidasi dan transaksi
sch|3.6,1.65|p 200|Scheduler\\nAPScheduler
wk|3.6,2.75|p 200|Automation Worker\\nantrean, retry, delapan job
svc|2,4.25|p 1060|Akun, preferensi, data akademik, komposisi nilai, tugas, presensi, baca berkas, alert, notifikasi, laporan, backup
orm|.4,5.7|p 220|SQLAlchemy ORM\\ncakupan data per peran
sql|2,5.7|db 220|MySQL
fs|3.6,5.7|db 220|Folder data: foto, tugas,\\nberkas masuk, laporan
bn|5.4,.1|i 200|Browser Notification API,\\nWeb Audio API
ts|5.4,2.75|i 200|Windows Task Scheduler
smtp|5.4,4.25|i 200|Email Service\\nserver SMTP
""", """
fe > three : persentase kelas
fe > bn : saat halaman terbuka
fe > auth : HTTP, cookie sesi, JSON
auth > page : halaman
auth > api : /api
sch > wk : memicu job
ts ~ wk : menyalakan
page > svc : login
api > svc
wk > svc
svc > orm
svc > fs : berkas
svc > smtp : SMTP
orm > sql : TCP 3306
""")
    return [d]


# D03 ----------------------------------------------------------------------------------------------
def use_case():
    d = Diagram("SAAS-D03", "UML Use Case Diagram", "Menjelaskan fungsi SAAS yang dapat dijalankan setiap aktor.", "fungsi utama. Semua use case selain Login memerlukan sesi aktif.", "application/permissions.py", cw=420, rh=80, top=170, offset=0,
                legend=(("ext/actor", "Aktor"), ("plain/usecase", "Use case"), ("line:endArrow=none;", "Asosiasi"), ("line:dashed=1;endArrow=open;", "Include atau extend")))
    d.frame(.62, -.2, 1.75, 17.6, "Smart Academic Automation System")
    d.n("admin", .2, 7.7, "Administrator", "ext", "actor").n("dosen", 2.75, 12.2, "Dosen", "ext", "actor").n("mhs", 2.75, 15.4, "Mahasiswa", "ext", "actor")
    cases = (("pengguna", .7, "Mengelola pengguna"), ("dsn", 1.7, "Mengelola dosen"), ("mhsw", 2.7, "Mengelola mahasiswa"), ("mk", 3.7, "Mengelola mata kuliah"), ("kelas", 4.7, "Mengelola kelas"), ("auto", 5.7, "Mengelola otomatisasi"), ("set", 6.7, "Mengelola pengaturan"),
             ("nilai", 7.7, "Mengelola komposisi dan nilai"), ("hadir", 9.7, "Mengelola pertemuan dan presensi"), ("tugas", 10.7, "Mengelola dan menilai tugas"), ("lapor", 11.7, "Melihat laporan"), ("login", 12.7, "Login"), ("notif", 13.7, "Mengelola notifikasi pribadi"),
             ("profil", 14.7, "Mengatur foto dan tampilan"), ("kumpul", 15.7, "Mengumpulkan tugas"), ("lihat", 16.7, "Melihat nilai dan presensi sendiri"))
    for key, row, text in cases:
        d.n(key, 1, row, text, "plain", "usecase")
        if key not in ("lihat", "kumpul"):
            d.e("admin", key, end="none", straight=True, side=True)
    for key in ("nilai", "hadir", "tugas", "lapor", "login", "notif", "profil"):
        d.e("dosen", key, end="none", straight=True, side=True)
    for key in ("login", "notif", "profil", "kumpul", "lihat"):
        d.e("mhs", key, end="none", straight=True, side=True)
    d.n("impor", 1.95, 2.7, "Import mahasiswa dari Excel", "plain", "usecase").n("berkas", 1.95, 6.4, "Membaca nilai dari berkas", "plain", "usecase").n("aturan", 2.02, 8.6, "Mengevaluasi aturan akademik", "plain", "usecase")
    d.e("berkas", "nilai", "«extend»", True, end="open", straight=True)
    d.e("impor", "mhsw", "«extend»", True, end="open", straight=True).e("nilai", "aturan", "«include»", True, end="open", straight=True).e("hadir", "aturan", "«include»", True, end="open", straight=True)
    return [d]


# D04 ----------------------------------------------------------------------------------------------
def activity():
    d = Diagram("SAAS-D04", "UML Activity Diagram", "Menjelaskan alur bisnis dari login sampai data, laporan, dan notifikasi tersimpan.", "tiga peran. Aturan izin per modul ada di SAAS-D10.",
                "application/routes, application/services", cw=240, rh=104, top=190,
                legend=(("ext/initial", "Mulai"), ("ext/final", "Selesai"), ("proc/process", "Aktivitas"), ("plain/dec", "Keputusan atau penggabungan"), ("line", "Alur kendali, kondisi ditulis dalam kurung siku")))
    for start, span, title in ((0, 2, "Pengguna: Administrator, Dosen, atau Mahasiswa"), (2, 1, "Sistem: akses dan validasi"), (3, 1, "Sistem: proses akademik"), (4, 1, "Sistem: keluaran")):
        d.frame(start, -.36, span, 14.9, title)
    fill(d, """
a0|.5,0|init|x
m0|.5,.8|m|x
a1|.5,1.8|act 280|Memasukkan nama pengguna dan kata sandi
c1|2,1.8|act 180|Memeriksa akun dan kata sandi
d1|2,3|d|Akun valid?
c2|2,4.2|act 180|Membuat sesi dan memuat peran
d2|2,5.4|d|Peran?
b1|0,6.6|act 200|Administrator: mengelola data akademik atau meminta laporan
b2|1,6.6|act 200|Dosen: mengisi nilai, presensi, tugas, atau meminta laporan
b3|.5,7.9|act 240|Mahasiswa: mengumpulkan tugas
m1|2,7.9|m|x
c3|2,8.8|act 180|Memeriksa izin, cakupan, dan isian
d3|2,9.8|d|Permintaan valid?
c4|2,11.1|act 180|Menampilkan alasan penolakan
f1|2,12.1|fin|x
d4|3,4.2|d|Jenis permintaan?
p1|3,5.6|act 180|Menghitung nilai akhir atau kehadiran
p2|3,6.7|act 180|Mengevaluasi aturan akademik
d5|3,7.9|d|Melanggar batas?
m2|3,9.3|m|x
o1|4,4.2|act 180|Menyusun laporan PDF atau Excel
o2|4,7.9|act 180|Membuat alert dan notifikasi
m3|4,10.3|m|x
o3|4,11.3|act 180|Menyimpan data dan log aktivitas
o4|4,12.4|act 180|Menampilkan hasil
f2|4,13.4|fin|x
""", """
a0 > m0 > a1 > c1 > d1
d1 > m0 : [tidak valid]
d1 > c2 : [valid]
c2 > d2
d2 > b1 : [Administrator]
d2 > b2 : [Dosen]
d2 > b3 : [Mahasiswa]
b1 > m1
b2 > m1
b3 > m1
m1 > c3 > d3
d3 > c4 : [tidak valid]
c4 > f1
d3 > d4 : [valid]
d4 > o1 : [laporan]
d4 > p1 : [nilai, presensi]
d4 > m2 : [data master,\\npengumpulan tugas]
p1 > p2 > d5
d5 > o2 : [ya]
d5 > m2 : [tidak]
m2 > m3
o1 > m3
o2 > m3
m3 > o3 > o4 > f2
""")
    return [d]


# D05 ----------------------------------------------------------------------------------------------
def sequence():
    d = Diagram("SAAS-D05", "UML Sequence Diagram", "Menjelaskan urutan pesan antarkomponen pada empat proses utama.", "login, simpan nilai atau presensi, pengiriman notifikasi, dan pembacaan berkas. Kegagalan validasi ada di SAAS-D10.",
                "services/accounts.py, grading.py, attendance.py, alerts.py, notifications.py, gradebook.py", legend=(("line", "Pesan sinkron"), ("line:dashed=1;endArrow=open;", "Balasan"), ("note", "alt: pilihan, opt: bersyarat, loop: berulang")))
    columns = {"user": 0, "fe": 1, "be": 2, "svc": 3, "ntf": 4, "db": 5, "wk": 6, "mail": 7}
    base = {"user": ("User", "ext"), "fe": ("Frontend", "proc"), "be": ("Flask Backend", "proc"), "svc": ("Business Service", "proc"), "ntf": ("Notification Service", "proc"), "db": ("MySQL", "ext"), "wk": ("Automation Worker", "proc"), "mail": ("Email Service", "ext")}

    def section(top, title, *keys, **rename):
        return Section(d, top, title, [(key, rename.get(key, base[key][0]), base[key][1]) for key in keys], columns, 200)

    a = section(150, "sd 1. Login dan validasi autentikasi", "user", "fe", "be", "svc", "db", svc="Authentication Service")
    a.call("user", "fe", "Isi akun, klik Masuk").call("fe", "be", "POST /login, token CSRF").call("be", "svc", "authenticate(akun, sandi)").call("svc", "db", "SELECT users berdasarkan username", "akun atau kosong")
    a.own("svc", "Cocokkan hash scrypt")
    a.begin("alt", "akun valid dan tidak terkunci", "user", "db")
    a.query("svc", "db", "UPDATE last_login_at, INSERT activity_logs").back("svc", "be", "data pengguna").own("be", "Buat sesi baru, COMMIT").back("be", "fe", "302 ke dashboard")
    a.other("akun salah, terkunci, atau nonaktif")
    a.query("svc", "db", "UPDATE failed_logins, INSERT activity_logs").back("svc", "be", "pesan gagal").back("be", "fe", "401 dengan pesan")
    a.end().back("fe", "user", "Tampilkan halaman")
    top = a.finish()

    b = section(top, "sd 2. Simpan nilai atau presensi dan buat alert", "user", "fe", "be", "svc", "ntf", "db")
    b.call("user", "fe", "Simpan isian").call("fe", "be", "PUT JSON, token CSRF").own("be", "Cek CSRF, sesi, izin, skema").call("be", "db", "SELECT kelas dalam cakupan pengguna", "kelas atau pertemuan")
    b.begin("alt", "nilai", "be", "db")
    b.call("be", "svc", "save_scores(kelas, nilai)").query("svc", "db", "Simpan component_scores dan grade_history").own("svc", "Jumlahkan nilai x bobot").query("svc", "db", "Simpan grades: nilai akhir, huruf, lulus").own("svc", "check_grades(kelas)")
    b.other("presensi")
    b.call("be", "svc", "save_meeting(presensi)").query("svc", "db", "INSERT atau UPDATE attendance").own("svc", "check_attendance(kelas)")
    b.end().call("svc", "db", "SELECT nilai atau rekap kehadiran", "hasil per peserta")
    b.begin("loop", "setiap peserta yang melanggar batas", "svc", "db").call("svc", "db", "SELECT alerts berdasarkan open_key", "alert terbuka atau kosong")
    b.begin("alt", "belum ada alert terbuka", "svc", "db").query("svc", "db", "INSERT alerts").call("svc", "ntf", "for_alert(alert)").query("ntf", "db", "INSERT notifications").back("ntf", "svc", "selesai")
    b.other("alert sudah terbuka").query("svc", "db", "UPDATE occurrences, last_seen_at").end().end()
    b.back("svc", "be", "ringkasan alert").query("be", "db", "COMMIT data, alert, notifikasi, dan log").back("be", "fe", "200 JSON").back("fe", "user", "Pesan berhasil")
    top = b.finish()

    c = section(top, "sd 3. Pengiriman notifikasi", "user", "fe", "be", "ntf", "db", "wk", "mail")
    c.begin("loop", "setiap 30 detik selama halaman terbuka", "user", "db")
    c.call("fe", "be", "GET /api/notifications/poll").call("be", "db", "SELECT notifikasi in-app yang belum dibaca", "notifikasi baru").back("be", "fe", "200 JSON")
    c.begin("opt", "ada yang baru dan prioritasnya cukup", "user", "be").query("fe", "user", "Toast, suara, notifikasi").end().end()
    c.own("wk", "Jadwal 5 menit tiba").call("wk", "ntf", "dispatch_emails()")
    c.begin("loop", "setiap email yang jatuh tempo", "ntf", "mail").query("ntf", "db", "UPDATE claimed_until").call("ntf", "mail", "Kirim pesan lewat SMTP")
    c.begin("alt", "diterima", "ntf", "mail").back("mail", "ntf", "250 OK").query("ntf", "db", "UPDATE status sent")
    c.other("gagal, percobaan 1 sampai 4").query("ntf", "db", "UPDATE status retrying").other("gagal, percobaan ke-5").query("ntf", "db", "UPDATE status failed").end()
    c.query("ntf", "db", "INSERT log, COMMIT").end().back("ntf", "wk", "jumlah sent, retrying, failed")
    top = c.finish()

    e = section(top, "sd 4. Membaca nilai atau presensi dari berkas", "fe", "svc", "ntf", "db", fe="Automation Worker", svc="Gradebook Service")
    e.own("fe", "Jadwal 1 menit tiba, ada berkas")
    e.call("fe", "svc", "process(nama, isi berkas)").own("svc", "Kenali jenis, periksa tiap baris").call("svc", "db", "SELECT kelas, peserta, komponen, pertemuan", "data pembanding")
    e.begin("alt", "ada baris valid", "svc", "db")
    e.query("svc", "db", "Simpan nilai atau presensi, imports").own("svc", "Hitung nilai akhir atau kehadiran").own("svc", "Periksa aturan alert").own("svc", "Tulis laporan PDF dan Excel")
    e.other("tidak ada baris valid")
    e.query("svc", "db", "INSERT imports berstatus rejected").end()
    e.back("svc", "fe", "hasil").call("fe", "ntf", "in_app(admin dan dosen kelas)").query("ntf", "db", "INSERT notifications").back("ntf", "fe", "selesai")
    e.query("fe", "db", "COMMIT").own("fe", "Pindahkan berkas ke selesai atau gagal")
    e.finish()
    return [d]


# D06 ----------------------------------------------------------------------------------------------
AUDIT = {"recorded_by", "updated_by", "created_by", "graded_by", "changed_by", "acknowledged_by", "resolved_by", "requested_by"}
HIDDEN = {"created_at", "updated_at", "phone", "resolution_note", "link", "description", "note", "topic", "ip_address", "position", "answer", "feedback", "published_at", "graded_at"}


def erd():
    d = Diagram("SAAS-D06", "Physical Entity Relationship Diagram", "Menjelaskan struktur 26 tabel MySQL dan hubungannya.", "kunci dan kolom penting. Kolom waktu standar dan kolom keterangan ada di DATABASE.md.",
                "application/models, database/migrations", legend=(("line:startArrow=ERmandOne;endArrow=ERzeroToMany;endFill=0;", "Satu ke nol atau banyak"), ("line:startArrow=ERmandOne;endArrow=ERzeroToOne;endFill=0;", "Satu ke nol atau satu"),
                                                                   ("line:startArrow=ERzeroToOne;endArrow=ERzeroToMany;endFill=0;", "Nol atau satu ke nol atau banyak"), ("note", "PK kunci utama, FK kunci tamu, UQ unik, NULL boleh kosong"), ("note", "FK berakhiran _by merujuk users.id, ditulis tanpa garis")))
    X = [60, 440, 820, 1200, 1580, 1960]
    places = {
        "user_preferences": (X[0], 200), "activity_logs": (X[0], 400), "notification_logs": (X[0], 960), "system_settings": (X[0], 1160),
        "users": (X[1], 200), "imports": (X[1], 560), "notifications": (X[1], 960),
        "students": (X[2], 200), "enrollments": (X[2], 480), "grades": (X[2], 660), "alerts": (X[2], 960),
        "lecturers": (X[3], 200), "classes": (X[3], 440), "attendance": (X[3], 740), "grade_history": (X[3], 960), "automation_logs": (X[3], 1240),
        "courses": (X[4], 200), "meetings": (X[4], 440), "grade_components": (X[4], 640), "component_scores": (X[4], 840), "automation_jobs": (X[4], 1240),
        "semesters": (X[5], 200), "assignments": (X[5], 440), "submissions": (X[5], 760), "grade_scales": (X[5], 1080), "worker_heartbeats": (X[5], 1240),
    }
    assert set(places) == set(db.metadata.tables), set(places) ^ set(db.metadata.tables)
    dialect = mysql.dialect()
    for name, (x, y) in places.items():
        rows = []
        for column in db.metadata.tables[name].columns:
            if column.name in HIDDEN:
                continue
            key = "PK" if column.primary_key else " ".join(filter(None, ("FK" if column.foreign_keys else "", "UQ" if column.unique else "")))
            kind = column.type.compile(dialect=dialect).replace("INTEGER", "INT").replace("NUMERIC", "DECIMAL").replace("BOOL", "TINYINT(1)").replace(", ", ",")
            rows.append((key, column.name, kind + (" NULL" if column.nullable else "")))
        d.grid(name, x, y + 20, name, (44, 146, 130), rows)
    for name in places:
        for column in db.metadata.tables[name].columns:
            for key in column.foreign_keys:
                if column.name not in AUDIT:
                    d.e(key.column.table.name, name, start="ERzeroToOne" if column.nullable else "ERmandOne", end="ERzeroToOne" if column.unique else "ERzeroToMany", end_fill=0)
    return [d]


# D07 ----------------------------------------------------------------------------------------------
FLOWS = {  # (asal, tujuan): aliran data. Level 0 dan Level 1 memakai daftar yang sama agar seimbang.
    ("Administrator", "1.0"): ("kredensial", "data akun"), ("Dosen", "1.0"): ("kredensial",), ("Mahasiswa", "1.0"): ("kredensial",),
    ("1.0", "Administrator"): ("hasil login",), ("1.0", "Dosen"): ("hasil login",), ("1.0", "Mahasiswa"): ("hasil login",),
    ("Administrator", "2.0"): ("data akademik", "aturan akademik"),
    ("Dosen", "3.0"): ("komposisi dan nilai",), ("Dosen", "4.0"): ("status presensi",), ("Administrator", "3.0"): ("berkas nilai",), ("Administrator", "4.0"): ("berkas presensi",),
    ("Dosen", "7.0"): ("tugas dan penilaian",), ("Mahasiswa", "7.0"): ("jawaban tugas",), ("7.0", "Mahasiswa"): ("umpan balik",),
    ("5.0", "Administrator"): ("notifikasi",), ("5.0", "Dosen"): ("notifikasi",), ("5.0", "Mahasiswa"): ("notifikasi",), ("5.0", "Email Service"): ("email alert",), ("Email Service", "5.0"): ("status kirim",),
    ("Administrator", "6.0"): ("permintaan laporan",), ("Dosen", "6.0"): ("permintaan laporan",), ("6.0", "Administrator"): ("laporan",), ("6.0", "Dosen"): ("laporan",), ("6.0", "Mahasiswa"): ("rekap nilai dan kehadiran",),
}
ENTITY = {"Administrator": "adm", "Dosen": "dsn", "Mahasiswa": "mhs", "Email Service": "eml"}


def data_flow():
    legend = (("ext", "Entitas eksternal"), ("proc/process", "Proses bernomor"), ("data/flow_store", "Penyimpanan data"), ("line", "Aliran data"))
    zero = Diagram("SAAS-D07", "Data Flow Diagram", "Menjelaskan data yang masuk ke SAAS dan keluar dari SAAS.", "SAAS sebagai satu proses. Rinciannya ada di halaman 2.", "SRS, application/services", page=(1, 2), page_name="Data Flow Diagram, Level 0", cw=450, rh=270, left=-110, legend=(legend[0], legend[1], legend[3]))
    zero.process("p", 1, .8, "0", "Smart Academic Automation System", w=240, h=620)
    zero.n("adm", 0, .1, "Administrator", "ext", h=240).n("dsn", 0, 1.5, "Dosen", "ext", h=240).n("mhs", 2, .1, "Mahasiswa", "ext", h=240).n("eml", 2, 1.5, "Email Service", "ext", h=100)
    totals = {}
    for (a, b), names in FLOWS.items():
        pair = (ENTITY[a], "p") if a in ENTITY else ("p", ENTITY[b])
        totals.setdefault(pair, [])
        totals[pair] += [name for name in names if name not in totals[pair]]
    for (a, b), names in totals.items():
        for name in names:
            zero.e(a, b, name)

    one = Diagram("SAAS-D07", "Data Flow Diagram", "Menjelaskan tujuh proses SAAS dan data yang berpindah di antaranya.", "aliran data. Jadwal otomatisasi ada di SAAS-D09, log aktivitas ada di SAAS-D10.", "application/services, application/models", page=(2, 2), page_name="Data Flow Diagram, Level 1",
                  cw=300, rh=100, left=-30, legend=(*legend, ("note", "Entitas atau penyimpanan dengan nama sama adalah objek yang sama")))
    one.process("1.0", 1, 1.2, "1.0", "Authentication", h=360).process("2.0", 1, 4.1, "2.0", "Academic Data Management", h=120).process("3.0", 1, 6.1, "3.0", "Grade Processing", h=160).process("4.0", 1, 8.3, "4.0", "Attendance Processing", h=140).process("7.0", 1, 10.5, "7.0", "Assignment Processing", h=140)
    one.process("6.0", 3, 1.6, "6.0", "Reporting", h=440).process("5.0", 3, 8, "5.0", "Alert and Notification", h=660)
    one.store("d1", 2, .1, "D1", "users, user_preferences").store("d2", 2, 3.6, "D2", "students, lecturers, courses, classes, semesters, enrollments", h=70).store("d6", 2, 4.9, "D6", "grade_scales, system_settings", w=220).store("d3", 2, 5.9, "D3", "grades, grade_components, component_scores, grade_history", h=70).store("d7x", 2, 7, "D7", "assignments, submissions")
    one.store("d4", 2, 8.3, "D4", "meetings, attendance").store("d5", 2, 9.5, "D5", "alerts, notifications").store("d7", 2, 10.5, "D7", "assignments, submissions")
    one.store("d3x", 2, 1.3, "D3", "grades, component_scores").store("d4x", 2, 2.3, "D4", "meetings, attendance").store("d2x", .1, 9.1, "D2", "students, lecturers, courses, classes, semesters, enrollments", h=70)
    spots = {("Administrator", "1.0"): (0, 0), ("Dosen", "1.0"): (0, 1.2), ("Mahasiswa", "1.0"): (0, 2.4), ("Administrator", "2.0"): (0, 4.1), ("Administrator", "3.0"): (0, 5.9), ("Administrator", "4.0"): (0, 5.9), ("Dosen", "3.0"): (0, 7.4), ("Dosen", "4.0"): (0, 7.4),
             ("Dosen", "7.0"): (0, 10.3), ("Mahasiswa", "7.0"): (0, 11.4),
             ("Administrator", "6.0"): (4, 0), ("Dosen", "6.0"): (4, 1.2), ("6.0", "Mahasiswa"): (4, 2.4), ("5.0", "Administrator"): (4, 5.6), ("5.0", "Dosen"): (4, 6.8), ("5.0", "Mahasiswa"): (4, 8.0), ("5.0", "Email Service"): (4, 9.2)}
    copies = {}
    for (a, b), names in FLOWS.items():
        entity, process = (a, b) if a in ENTITY else (b, a)
        place = spots.get((a, b)) or spots[(b, a)]
        key = copies.setdefault((entity, place), f"{ENTITY[entity]}{len(copies)}")
        if key not in one.nodes:
            one.n(key, *place, entity, "ext", w=140, h=71)
        if len(names) == 1 or process == "1.0":
            one.e(*((key, process) if a == entity else (process, key)), ", ".join(names))
        else:
            for name in names:
                one.e(key, process, name)
    for a, b, text in (("1.0", "d1", "akun"), ("d1", "1.0", "hash kata sandi"), ("2.0", "d2", "data akademik"), ("2.0", "d6", "aturan"), ("d2", "3.0", "peserta"), ("d2x", "4.0", "peserta"), ("d6", "3.0", "bobot, kategori"), ("3.0", "d3", "nilai akhir"), ("4.0", "d4", "presensi"), ("d7x", "3.0", "nilai tugas"), ("7.0", "d7", "tugas, pengumpulan"), ("d7", "5.0", "tugas baru, batas waktu"),
                       ("d2", "6.0", "data master"), ("d3x", "6.0", "nilai"), ("d4x", "6.0", "presensi"), ("d3", "5.0", "nilai akhir"), ("d4", "5.0", "kehadiran"), ("d6", "5.0", "batas"), ("5.0", "d5", "alert, status kirim"), ("d5", "5.0", "antrean email")):
        one.e(a, b, text)
    # Pemeriksaan keseimbangan: himpunan aliran luar di kedua level harus sama.
    outer = {(edge["a"], edge["b"], name.strip()) for edge in zero.edges for name in edge["label"].replace("\n", " ").split(",")}
    strip = lambda key: key[:3] if key[:3] in ENTITY.values() else "p"
    inner = {(strip(edge["a"]), strip(edge["b"]), name.strip()) for edge in one.edges if "p" != strip(edge["a"]) or "p" != strip(edge["b"]) for name in edge["label"].split(",")}
    if outer != inner:
        zero.problems.append(f"DFD tidak seimbang: {outer ^ inner}")
    return [zero, one]


# D08 ----------------------------------------------------------------------------------------------
def deployment():
    d = Diagram("SAAS-D08", "UML Deployment Diagram", "Menjelaskan penempatan proses SAAS pada komputer Windows dan jalur komunikasinya.", "satu server Windows. Aturan bisnis dan antarmuka tidak ditampilkan.", "run.py, automation/worker.py, scripts/", cw=350, rh=170, top=160,
                legend=(("ext/cube", "Node: perangkat atau lingkungan eksekusi"), ("line:endArrow=none;", "Jalur komunikasi dan protokol"), ("line:dashed=1;endArrow=open;", "Ketergantungan")))
    d.frame(0, 0, .95, 3.45, "«device» Perangkat pengguna", cube=True, fill="#F1F3F2").frame(1.25, 0, 1.95, 3.45, "«device» Komputer Windows 10 atau 11", cube=True, fill="#F1F3F2").frame(3.5, 1.2, .95, 1.15, "«device» Server email", cube=True, fill="#F1F3F2")
    fill(d, """
br|-.03,.25|cube 240x130|«executionEnvironment»\\nWeb Browser\\n\\nartifact: static/js, static/css
bn|-.03,2.3|cube 240x110|«executionEnvironment»\\nBrowser Notification API\\nWeb Audio API
web|1.22,.25|cube 250x130|«executionEnvironment»\\nPython 3.11 sampai 3.13, Waitress\\nFlask Application Server\\nartifact: run.py, application/
db|2.22,.25|cube 250x130|«executionEnvironment»\\nMySQL Database Server\\n\\nartifact: skema saas_db
wk|2.22,1.32|cube 250x130|«executionEnvironment»\\nPython Automation Worker\\nScheduler: APScheduler\\nartifact: automation/, application/
ts|1.22,1.32|cube 250x130|«executionEnvironment»\\nWindows Task Scheduler\\n\\nartifact: tugas SAAS Worker
fs|2.22,2.35|cube 250x110|«executionEnvironment»\\nSistem berkas NTFS\\nartifact: data, logs, reports, backups
smtp|3.47,1.32|cube 240x110|«executionEnvironment»\\nEmail Service\\nserver SMTP
""")
    for a, b, text in (("br", "web", "HTTP 5000"), ("web", "db", "TCP 3306"), ("wk", "db", "TCP 3306"), ("wk", "smtp", "SMTP 587"), ("wk", "fs", "akses berkas"), ("web", "fs", "akses berkas")):
        d.e(a, b, text, end="none")
    d.e("br", "bn", "memakai", True, end="open", end_fill=0).e("ts", "wk", "menyalakan", True, end="open", end_fill=0)
    return [d]


# D09 ----------------------------------------------------------------------------------------------
def automation():
    d = Diagram("SAAS-D09", "Automation Workflow Diagram", "Menjelaskan satu siklus job otomatis dari jadwal, pelaksanaan, sampai percobaan ulang.", "delapan job worker. Administrator dapat mengubah jadwal di halaman Otomatisasi.",
                "automation/scheduler.py, automation/runner.py, automation/jobs/", cw=240, rh=112, top=190,
                legend=(("infra/end", "Mulai atau selesai"), ("infra", "Proses terjadwal"), ("proc", "Proses oleh worker"), ("plain/dec", "Keputusan"), ("data/store", "Tabel MySQL"), ("line", "Alur"), ("line:dashed=1;", "Interaksi database dan jadwal berikutnya")))
    for start, span, title in ((0, 1, "Scheduler"), (1, 2, "Worker: kendali job"), (3, 2, "Worker: job kehadiran dan alert"), (5, 1, "MySQL"), (6, 2, "Worker: job email dan retry"), (8, 1, "Worker: job berkas"), (9, 1, "Worker: job rutin")):
        d.frame(start, -.36, span, 11.7, title)
    fill(d, """
s0|0,0|s 180|Windows Task Scheduler menjaga worker aktif
s1|0,1.6|i 190x190|Jadwal job tiba\\ntiap 1 menit baca berkas\\ntiap 5 menit email, kesehatan\\ntiap 15 menit cek alert\\n07.00 pengingat tugas\\n08.00 cek kehadiran\\n17.00 laporan harian\\n23.00 backup\\natau permintaan manual
k1|1,1.6|d|Jadwal sudah dijalankan?
k0|1,2.9|s|Lewati
k2|2,1.6|p|Klaim job, catat Running
l1|5,1.6|db|automation_logs
k3|2,3|p|Pilih job sesuai kode
a1|3,3|p|Hitung kehadiran dan periksa aturan
a2|3,4.2|d|Batas dilanggar?
a3|3,5.5|d|Alert terbuka sudah ada?
a4|3,6.8|p|Buat alert dan notifikasi
a5|4,4.2|p|Tutup alert yang sudah pulih
a6|4,5.5|p|Perbarui hitungan alert
t1|5,5.5|db|alerts, notifications
e1|6,3|p|Klaim email yang jatuh tempo
e2|6,4.2|p|Kirim lewat SMTP
e3|6,5.5|d|Diterima server?
e4|6,6.8|d|Percobaan ke-5?
e5|7,5.5|p|Status Sent
e6|7,6.8|p|Status Failed, alert administrator
e7|6,8.1|p|Status Retrying, jeda 5, 10, 20, 40 menit
f1|8,3|p|Baca berkas di folder masuk
f2|8,4.2|d|Ada baris valid?
f3|8,5.5|p|Simpan, hitung ulang, periksa aturan alert
f4|8,6.8|p|Buat laporan PDF dan Excel, pindah ke selesai
f5|8,8.1|p|Pindah ke gagal, kabari administrator
r1|9,3.6|p 180x200|Pengingat tugas: notifikasi\\nLaporan harian: PDF\\nCek kesehatan: database, disk, SMTP\\nBackup: ZIP, checksum
j1|6,9.3|p! 1580|Job mengembalikan ringkasan atau melempar error
k4|2,9.3|d|Job berhasil?
k5|2,10.4|p|Catat Success, durasi, dan log aktivitas
k6|2,8.1|d|Masih ada jatah retry?
k7|2,6.8|p|Catat Failed, antrekan ulang setelah 60 detik
k8|1,8.1|p|Catat Failed, buat alert Critical
z1|1,10.4|s|Selesai
""", """
s0 > s1
s1 > k1
k1 > k0 : [ya]
k1 > k2 : [tidak]
k2 ~ l1 : tulis
k2 > k3
k3 > a1 : kehadiran,\\nalert
k3 > e1 : email
k3 > f1 : berkas
k3 > r1 : rutin
f1 > f2
f2 > f3 : [ya]
f2 > f5 : [tidak]
f3 > f4
a1 > a2
a2 > a5 : [tidak]
a2 > a3 : [ya]
a3 > a6 : [ya]
a3 > a4 : [tidak]
a5 ~ t1
a6 ~ t1 : tulis
a4 ~ t1
t1 ~ e1 : baca
e1 > e2 > e3
e3 > e5 : [ya]
e3 > e4 : [tidak]
e4 > e6 : [ya]
e4 > e7 : [tidak]
e7 ~ e1 : jadwal berikutnya
a4 > j1
a5 > j1
a6 > j1
e5 > j1
e6 > j1
e7 > j1
f4 > j1
f5 > j1
r1 > j1
j1 > k4
k4 > k5 : [ya]
k4 > k6 : [tidak]
k6 > k7 : [ya]
k6 > k8 : [tidak]
k7 > k2 : percobaan berikutnya
k8 > z1
k5 > z1
""")
    return [d]


# D10 ----------------------------------------------------------------------------------------------
MODULES = (("Dashboard", "dashboard.read", None), ("Pengguna", "users.manage", "users.manage"), ("Mahasiswa", "students.read", "students.write"), ("Import dan export mahasiswa", "students.import", "students.import"), ("Dosen", "lecturers.read", "lecturers.write"),
           ("Mata kuliah", "courses.read", "courses.write"), ("Kelas dan semester", "classes.read", "classes.write"), ("Pendaftaran kelas", "enrollments.read", "enrollments.write"), ("Nilai", "grades.read", "grades.write"), ("Presensi", "attendance.read", "attendance.write"),
           ("Tugas", "assignments.read", "assignments.write"), ("Pengumpulan tugas", "assignments.read", "submissions.write"), ("Foto profil", "photos.read", None), ("Profil dan tampilan", "profile.manage", "profile.manage"),
           ("Alert", "alerts.read", "alerts.manage"), ("Notifikasi pribadi", "notifications.read", "notifications.read"), ("Pengiriman email", "notifications.manage", "notifications.manage"), ("Laporan nilai dan presensi", "reports.read", None), ("Laporan lainnya", "reports.all", None),
           ("Otomatisasi", "automation.manage", "automation.manage"), ("Log aktivitas", "logs.read", None), ("Pengaturan", "settings.manage", "settings.manage"))
UNSCOPED = {"courses.read", "lecturers.read", "notifications.read"}
PERSONAL = {"profile.manage", "notifications.read"}


def rights():
    covered = {name for _, *pair in MODULES for name in pair if name} | {"students.export", "students.list"}
    assert covered == set(PERMISSIONS), covered ^ set(PERMISSIONS)
    rows = [("Modul", "Administrator", "Dosen", "Mahasiswa")]
    for title, read, write in MODULES:
        row = [title]
        for role, scope in (("admin", ""), ("dosen", ", kelasnya"), ("mahasiswa", ", miliknya")):
            if write and role in PERMISSIONS[write][0]:
                row.append("Kelola" + (", miliknya" if write in PERSONAL else scope))
            elif role in PERMISSIONS[read][0]:
                row.append("Lihat" + ("" if read in UNSCOPED else scope))
            else:
                row.append("Tidak ada")
        rows.append(tuple(row))
    return rows


def security():
    d = Diagram("SAAS-D10", "Security and Role-Based Access Control Diagram", "Menjelaskan pemeriksaan identitas dan izin sebelum data dibaca atau diubah.", "login, setiap permintaan API, dan matriks hak akses. Urutan mengikuti kode.",
                "application/utils/api.py, permissions.py, repositories/scope.py, services/accounts.py", cw=205, rh=112, top=190,
                legend=(("ext", "Browser"), ("proc", "Proses atau kontrol keamanan"), ("plain/dec", "Pemeriksaan"), ("infra", "Penolakan dengan status HTTP"), ("data/store", "Tabel MySQL")))
    d.frame(0, -.36, 8, 2.97, "1. Authentication").frame(0, 2.7, 8, 3.75, "2. Authorization pada setiap permintaan API")
    fill(d, """
a1|0,0|x|POST /login\\nakun, kata sandi
a2|1,0|d|Token CSRF sah?
a3|2.2,0|d|Akun ada dan tidak terkunci?
a4|3.4,0|d|Hash scrypt cocok, akun aktif?
a5|4.7,0|p|Hapus sesi lama, buat sesi baru
a6|6,0|p|Cookie HttpOnly, SameSite Lax, 8 jam
x1|1,1.3|i|400
x2|2.2,1.3|i|401, akun tidak dikenal atau terkunci
x3|3.4,1.3|i|401, kunci 15 menit setelah 5 kali gagal
x4|5.35,1.3|p 190|Catat login berhasil dan gagal
l0|7,1.3|db|activity_logs
b1|0,3.15|x|Permintaan API\\ncookie, token, JSON
b2|1,3.15|d|Token CSRF sah?
b3|2.2,3.15|d|Sesi sah?
b4|3.4,3.15|d|Peran punya izin?
b5|4.6,3.15|d|Isian sesuai skema?
b6|5.8,3.15|d|Data dalam cakupan?
b7|7,3.15|p|Business Service
y1|1,4.45|i|400
y2|2.2,4.45|i|401
y3|3.4,4.45|i|403
y4|4.6,4.45|i|422
y5|5.8,4.45|i|404
o1|7,4.45|p|SQLAlchemy, query berparameter
o2|7,5.6|db|Data akademik, activity_logs
r1|4.6,5.6|p 200|Respons JSON, header CSP dan nosniff
r2|1,5.6|x 200|Browser menampilkan data sebagai teks, bukan HTML
""", """
a1 > a2
a2 > a3 : [ya]
a3 > a4 : [ya]
a4 > a5 : [ya]
a5 > a6
a2 > x1 : [tidak]
a3 > x2 : [tidak]
a4 > x3 : [tidak]
x3 > x4
x2 > x4
a5 > x4
x4 > l0
b1 > b2
b2 > b3 : [ya]
b3 > b4 : [ya]
b4 > b5 : [ya]
b5 > b6 : [ya]
b6 > b7 : [ya]
b2 > y1 : [tidak]
b3 > y2 : [tidak]
b4 > y3 : [tidak]
b5 > y4 : [tidak]
b6 > y5 : [tidak]
b7 > o1 > o2
o2 > r1 : hasil
r1 > r2
""")
    y = d.top + 112 * 6 + 100
    d.text(40, y, 500, "3. Matriks hak akses", 12, True, MUTED)
    d.grid("rbac", 40, y + 30, None, (260, 160, 180, 180), rights(), 24, header=True, center=(1, 2, 3))
    d.text(860, y + 32, 780, "Password Hashing: scrypt dengan salt. Kata sandi sementara wajib diganti saat login pertama.")
    d.text(860, y + 62, 780, "Session Management: mengganti kata sandi mengakhiri semua sesi lain.")
    d.text(860, y + 92, 780, "CSRF Protection: berlaku untuk POST, PUT, dan DELETE.")
    d.text(860, y + 122, 780, "Input Validation: skema di server untuk JSON, query, berkas Excel, dan CSV.")
    d.text(860, y + 152, 780, "SQL Injection Prevention: nilai dikirim sebagai parameter, kolom urut memakai daftar tetap.")
    d.text(860, y + 182, 780, "XSS Prevention: teks masuk sebagai text node, CSP menolak script inline.")
    d.text(860, y + 242, 780, "File Upload Protection: isi berkas diperiksa, foto ditulis ulang, berkas disimpan di luar kode dan diunduh lewat pemeriksaan izin.")
    d.text(860, y + 212, 780, "Audit Logging: login, perubahan data, import, export, otomatisasi, dan error.")
    return [d]


BUILDERS = (("System-Context", context), ("System-Architecture", architecture), ("Use-Case", use_case), ("Activity-Diagram", activity), ("Sequence-Diagram", sequence), ("Physical-ERD", erd), ("Data-Flow-Diagram", data_flow), ("Deployment-Diagram", deployment),
            ("Automation-Workflow", automation), ("Security-RBAC", security))
