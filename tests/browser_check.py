"""Pengujian browser terhadap server yang sedang berjalan dengan data contoh.

Jalankan: python tests/browser_check.py --password KATA_SANDI_DEMO
Hasil: reports/browser/hasil.json dan tangkapan layar. Data contoh ikut berubah selama pengujian.
"""
import argparse
import io
import json
import sys
import time
from pathlib import Path

from openpyxl import Workbook
from PIL import Image
from playwright.sync_api import expect, sync_playwright

VIEWPORTS = ((360, 800), (390, 844), (576, 900), (768, 1024), (1024, 768), (1366, 768), (1440, 900), (1920, 1080), (844, 390))
ROLE_VIEWPORTS = ((360, 800), (390, 844), (768, 1024), (1366, 768), (1440, 900), (1920, 1080), (844, 390))
ADMIN_PAGES = ("/", "/mahasiswa", "/mahasiswa/1", "/dosen", "/dosen/1", "/mata-kuliah", "/kelas", "/kelas/1#peserta", "/kelas/1#nilai", "/kelas/1#pertemuan",
               "/kelas/1#kehadiran", "/kelas/1#tugas", "/tugas", "/tugas/1", "/presensi#rekap", "/otomatisasi#berkas", "/nilai", "/presensi", "/alert", "/notifikasi", "/notifikasi#email", "/laporan", "/otomatisasi", "/log", "/pengguna", "/pengaturan", "/profil")
GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
OVERFLOW = """() => {
  const limit = document.documentElement.clientWidth + 1, bad = [];
  if (document.documentElement.scrollWidth > limit) bad.push('halaman ' + document.documentElement.scrollWidth);
  for (const node of document.querySelectorAll('main *, .topbar *')) {
    const box = node.getBoundingClientRect();
    if (box.width && box.right > limit && !node.closest('.table-wrap, .tabs, .scene, [hidden]')) bad.push(node.tagName + '.' + node.className);
  }
  for (const node of document.querySelectorAll('main button, main a.btn, .topbar button')) {
    const box = node.getBoundingClientRect();
    if (box.width && box.height < 24) bad.push('tombol kecil ' + node.textContent.slice(0, 20));
  }
  return bad.slice(0, 4);
}"""


class Runner:
    def __init__(self, base, password, folder):
        self.base, self.password, self.folder, self.results, self.pages = base, password, folder, [], []

    def check(self, name, scenario, expected, run):
        started = time.perf_counter()
        try:
            actual, status = run() or expected, "PASSED"
        except Exception as error:
            actual, status = f"{type(error).__name__}: {str(error)[:300]}", "FAILED"
            for index, page in enumerate(page for page in self.pages if not page.is_closed()):  # Bukti untuk melacak penyebab.
                self.shot(page, f"gagal-{len(self.results)}-{index}")
                print("  ", page.url, page.problems[-3:], page.locator(".toast, dialog .notice").all_inner_texts())
        self.results.append({"name": name, "scenario": scenario, "expected": expected, "actual": actual, "status": status,
                             "seconds": round(time.perf_counter() - started, 1)})
        print(status, name, "" if status == "PASSED" else actual, flush=True)

    def login(self, browser, username, **options):
        context = browser.new_context(viewport={"width": 1366, "height": 768}, **options)
        page = context.new_page()
        page.problems = []
        self.pages.append(page)
        page.on("pageerror", lambda error: page.problems.append(str(error)))
        page.on("console", lambda message: message.type == "error" and page.problems.append(message.text))
        page.goto(self.base + "/login")
        page.get_by_label("Nama pengguna").fill(username)
        page.get_by_label("Kata sandi", exact=True).fill(self.password)
        page.get_by_role("button", name="Masuk").click()
        page.wait_for_url(self.base + "/")
        return page

    def open(self, page, path):
        page.goto("about:blank")
        page.goto(self.base + path)
        page.wait_for_selector("#page > *:not([aria-busy])")
        page.wait_for_load_state("networkidle")

    def shot(self, page, name):
        page.screenshot(path=self.folder / f"{name}.png")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="http://127.0.0.1:5000")
    parser.add_argument("--password", required=True)
    options = parser.parse_args()
    folder = Path(__file__).resolve().parent.parent / "reports" / "browser"
    folder.mkdir(parents=True, exist_ok=True)
    run = Runner(options.base, options.password, folder)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=GL)
        page = run.login(browser, "admin.demo")
        signing_in(run, browser)
        flows(run, page)
        coursework(run, browser)
        gradebook(run, page)
        inbox(run, browser)
        appearance(run, browser)
        responsive(run, page)
        roles(run, browser)
        fallbacks(run, playwright, browser)
        performance(run, page)
        browser.close()
    (folder / "hasil.json").write_text(json.dumps(run.results, indent=1, ensure_ascii=False), encoding="utf-8")
    failed = sum(item["status"] == "FAILED" for item in run.results)
    print(f"{len(run.results) - failed} lulus, {failed} gagal")
    return 1 if failed else 0


def flows(run, page):
    def scene():
        run.open(page, "/")
        page.wait_for_selector(".scene canvas")
        page.wait_for_timeout(1500)
        labels = page.locator(".scene-label.name").count()
        assert labels == 7, labels
        run.shot(page, "dashboard")
        return "Canvas WebGL tampil dengan 7 balok kelas"
    run.check("Scene 3D dashboard", "Buka dashboard dengan WebGL aktif", "Balok kaca tampil untuk setiap kelas", scene)

    def crud():
        run.open(page, "/mahasiswa")
        page.get_by_role("button", name="Tambah mahasiswa").click()
        dialog = page.get_by_role("dialog")
        dialog.get_by_role("button", name="Tambah mahasiswa").click()
        expect(dialog.get_by_text("Wajib diisi.").first).to_be_visible()
        dialog.get_by_label("NIM").fill("99000001")
        dialog.get_by_label("Nama lengkap").fill("<b>Uji Browser</b>")
        dialog.get_by_label("Program studi").fill("Informatika")
        dialog.get_by_role("button", name="Tambah mahasiswa").click()
        expect(dialog).to_have_count(0)
        page.get_by_label("Cari NIM, nama, atau email").fill("99000001")
        expect(page.get_by_role("link", name="<b>Uji Browser</b>")).to_be_visible()  # HTML tampil sebagai teks.
        page.get_by_role("button", name="Ubah <b>Uji Browser</b>").click()
        dialog.get_by_label("Nama lengkap").fill("Uji Browser")
        dialog.get_by_role("button", name="Simpan").click()
        expect(page.get_by_role("link", name="Uji Browser", exact=True)).to_be_visible()
        page.get_by_role("button", name="Hapus Uji Browser").click()
        dialog.get_by_role("button", name="Hapus mahasiswa").click()
        expect(page.get_by_text("Tidak ada yang cocok")).to_be_visible()
    run.check("CRUD mahasiswa lewat form", "Validasi kosong, tambah nama berisi HTML, ubah, hapus", "Validasi tampil, HTML tidak dieksekusi, data berubah lalu terhapus", crud)

    def importing():
        book = Workbook()
        book.active.append(["NIM", "Nama", "Email", "Telepon", "Program Studi", "Angkatan", "Status"])
        book.active.append(["99000002", "Import Satu", "", "", "Informatika", 2025, "aktif"])
        book.active.append(["24010001", "Ganda", "", "", "Informatika", 2025, "aktif"])
        buffer = io.BytesIO()
        book.save(buffer)
        run.open(page, "/mahasiswa")
        page.get_by_role("button", name="Import Excel").click()
        page.locator("#import-file").set_input_files({"name": "uji.xlsx", "mimeType": "application/octet-stream", "buffer": buffer.getvalue()})
        page.get_by_role("button", name="Periksa berkas").click()
        expect(page.get_by_text("1 dari 2 baris siap disimpan.")).to_be_visible()
        page.get_by_role("button", name="Simpan 1 mahasiswa").click()
        expect(page.get_by_text("1 mahasiswa disimpan.")).to_be_visible()
    run.check("Import Excel lewat form", "Unggah 2 baris, satu NIM ganda", "Baris ganda ditolak, satu baris tersimpan", importing)

    def grading():
        run.open(page, "/kelas/5#nilai")
        row = page.locator("tbody tr").first
        for index, value in enumerate(("80", "70", "90")):
            row.locator("input").nth(index).fill(value)
        page.get_by_role("button", name="Simpan nilai").click()
        expect(page.get_by_text("Nilai 1 peserta disimpan dan nilai akhir dihitung.")).to_be_visible()
        expect(page.locator("tbody tr").first.locator('[data-label="Huruf"]')).to_have_text("B")
        expect(page.locator("tbody tr").first.locator('[data-label="Nilai akhir"]')).to_have_text("80")
        page.get_by_role("button", name="Riwayat nilai").first.click()
        expect(page.get_by_role("dialog").get_by_text("Nilai akhir").first).to_be_visible()
        page.keyboard.press("Escape")
        row = page.locator("tbody tr").first
        row.locator("input").first.fill("120")
        expect(page.get_by_role("button", name="Simpan nilai")).to_be_disabled()
        row.locator("input").first.fill("80")
        run.shot(page, "nilai")
    run.check("Input nilai", "Isi 80, 70, 90 lalu simpan. Coba nilai 120", "Nilai akhir 80 dengan huruf B. Nilai 120 tidak bisa disimpan", grading)

    def presence():
        run.open(page, "/presensi?kelas=5")
        expect(page.get_by_text("21 peserta belum dipilih")).to_be_visible()
        expect(page.get_by_role("button", name="Simpan presensi")).to_be_disabled()
        page.locator("input[value=sakit]").first.check()
        page.get_by_label("Keterangan").first.fill("Surat dokter")
        page.get_by_role("button", name="Tandai sisanya hadir").click()
        page.get_by_label("Filter status").select_option("sakit")
        expect(page.locator("tbody tr:visible")).to_have_count(1)
        page.get_by_label("Filter status").select_option("")
        page.get_by_label("Cari nama atau NIM").fill("24010003")
        expect(page.locator("tbody tr:visible")).to_have_count(1)
        page.get_by_label("Cari nama atau NIM").fill("")
        run.shot(page, "daftar-hadir")
        page.get_by_role("button", name="Simpan presensi").click()
        expect(page.get_by_text("Presensi disimpan.")).to_be_visible()
        expect(page.get_by_label("Keterangan").first).to_have_value("Surat dokter")
        with page.expect_download() as download:
            page.get_by_role("button", name="Export Excel").click()
        assert Path(download.value.path()).stat().st_size > 1500
    run.check("Daftar hadir", "Pilih kelas, isi sakit dengan keterangan, saring, cari, simpan, export", "Tidak bisa disimpan sebelum lengkap. Data tersimpan dan berkas terunduh", presence)

    def alert():
        run.open(page, "/alert")
        page.get_by_role("button", name="Tandai diketahui").first.click()
        expect(page.get_by_text("Alert ditandai diketahui.")).to_be_visible()
        page.get_by_role("button", name="Selesaikan").first.click()
        page.get_by_label("Catatan penanganan").fill("Diuji")
        page.get_by_role("dialog").get_by_role("button", name="Selesaikan").click()
        expect(page.get_by_text("Alert diselesaikan.")).to_be_visible()
        run.shot(page, "alert")
    run.check("Siklus alert", "Tandai diketahui lalu selesaikan dengan catatan", "Status berubah dan pesan sukses tampil", alert)

    def automation():
        run.open(page, "/otomatisasi")
        expect(page.get_by_text("Worker aktif")).to_be_visible()
        page.get_by_role("button", name="Jalankan Cek kesehatan sistem").click()
        expect(page.get_by_text("Permintaan dikirim ke worker.")).to_be_visible()
        page.wait_for_timeout(7000)
        page.get_by_role("tab", name="Riwayat eksekusi").click()
        expect(page.locator("tbody tr").filter(has_text="Cek kesehatan sistem").first.get_by_text("Berhasil")).to_be_visible(timeout=15000)
        run.shot(page, "otomatisasi")
    run.check("Job manual dari web", "Jalankan Cek kesehatan sistem", "Worker mengambil antrean dan status menjadi Berhasil", automation)

    def exporting():
        run.open(page, "/laporan")
        for name in ("Laporan nilai PDF", "Laporan presensi Excel", "Laporan alert PDF"):
            with page.expect_download() as download:
                page.get_by_role("button", name=name).click()
            assert Path(download.value.path()).stat().st_size > 1500
    run.check("Unduh laporan", "Klik PDF dan Excel", "Berkas terunduh", exporting)

    def settings():
        run.open(page, "/pengaturan")
        page.get_by_label("Bobot tugas kelas baru (%)").fill("30")
        page.get_by_role("button", name="Simpan pengaturan").click()
        expect(page.get_by_text("Total bobot tugas, UTS, dan UAS harus 100%.").first).to_be_visible()
    run.check("Validasi pengaturan", "Ubah bobot tugas menjadi 30 saja", "Ditolak karena total bukan 100%", settings)

    def search():
        run.open(page, "/")
        page.get_by_label("Pencarian", exact=True).fill("web")
        expect(page.locator("#search-results a").first).to_be_visible()
        page.keyboard.press("ArrowDown")
        page.keyboard.press("Enter")
        page.wait_for_url("**/kelas/*")
    run.check("Pencarian global", "Ketik web lalu pilih dengan keyboard", "Halaman kelas terbuka", search)

    def alarm():
        run.open(page, "/profil")
        page.evaluate("() => { window.tones = []; addEventListener('bunyi', (event) => window.tones.push(event.detail)); }")
        box = page.get_by_label("Suara peringatan")
        box.uncheck()
        page.wait_for_timeout(200)
        silent = page.evaluate("async () => (await import('/static/js/core/notify.js')).beep('critical')")
        box.check()
        page.wait_for_timeout(400)
        assert not silent and page.evaluate("window.tones") == ["warning"], page.evaluate("window.tones")
    run.check("Pengaturan suara", "Matikan suara, picu peringatan, lalu aktifkan lagi", "Tidak berbunyi saat dimatikan. Berbunyi satu kali saat diaktifkan", alarm)
    run.check("Konsol browser", "Seluruh alur di atas", "Tidak ada kesalahan JavaScript", lambda: _clean(page))


def signing_in(run, browser):
    def login():
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        page.goto(run.base + "/login")
        page.wait_for_selector(".campus canvas.ready")
        run.shot(page, "login")
        page.get_by_role("button", name="Masuk").click()
        expect(page.get_by_text("Isi nama pengguna.")).to_be_visible()
        page.get_by_label("Nama pengguna").fill("admin.demo")
        secret = page.get_by_label("Kata sandi", exact=True)
        secret.fill("salah-sekali")
        page.get_by_role("button", name="Tampilkan kata sandi").click()
        assert secret.get_attribute("type") == "text"
        page.get_by_role("button", name="Masuk").click()
        expect(page.get_by_role("alert")).to_have_text("Nama pengguna atau kata sandi salah.")
        secret.fill(run.password)
        page.get_by_role("button", name="Masuk").click()
        page.wait_for_url(run.base + "/")
        expect(page.get_by_text("Anda masuk sebagai Admin Contoh.")).to_be_visible()
        page.close()
    run.check("Halaman login", "Kosongkan isian, salah sandi, tampilkan sandi, lalu masuk", "Pesan sesuai untuk setiap keadaan dan dashboard terbuka", login)

    def sizes():
        for scheme in ("light", "dark"):
            for width, height in VIEWPORTS:
                page = browser.new_page(viewport={"width": width, "height": height}, color_scheme=scheme)
                page.goto(run.base + "/login")
                assert page.evaluate("document.documentElement.scrollWidth") <= width, (width, scheme)
                picture = page.locator(".campus").bounding_box()
                assert picture["height"] > 180 and page.get_by_role("button", name="Masuk").bounding_box()["height"] >= 44, (width, picture)
                if width in (390, 768):
                    page.wait_for_timeout(900)
                    run.shot(page, f"login-{width}-{scheme}")
                page.close()
        return f"{len(VIEWPORTS)} ukuran, dua tema"
    run.check("Login responsif", "Buka login pada semua ukuran dan dua tema", "Gambar gedung dan formulir tampil tanpa overflow", sizes)


def coursework(run, browser):
    """Dosen membuat tugas, mahasiswa mengumpulkan, dosen menilai, mahasiswa melihat nilainya."""
    teacher, learner = run.login(browser, "0510018801"), run.login(browser, "24010001")
    title = f"Tugas uji {time.strftime('%H%M%S')}"

    def compose():
        run.open(teacher, "/kelas/2#nilai")
        teacher.get_by_role("button", name="Atur komposisi").click()
        dialog = teacher.get_by_role("dialog")
        weights = dialog.get_by_label("Bobot (%)")
        weights.nth(1).fill("30")
        expect(dialog.get_by_text("Kurang 10%")).to_be_visible()
        expect(dialog.get_by_role("button", name="Simpan komposisi")).to_be_disabled()
        weights.nth(2).fill("50")
        dialog.get_by_role("button", name="Simpan komposisi").click()
        expect(dialog).to_have_count(0)
        expect(teacher.locator("#page .weights").get_by_text("UAS 50%")).to_be_visible()
    run.check("Komposisi nilai", "Ubah UTS menjadi 30%, lalu UAS menjadi 50%", "Tombol simpan terkunci sampai total 100%, lalu nilai dihitung ulang", compose)

    def create():
        run.open(teacher, "/tugas")
        teacher.get_by_role("button", name="Buat tugas").click()
        teacher.get_by_role("button", name="Pilih Pemrograman Web A").click()
        dialog = teacher.get_by_role("dialog")
        dialog.get_by_label("Judul").fill(title)
        dialog.get_by_label("Petunjuk pengerjaan").fill("Unggah berkas PDF.")
        dialog.get_by_role("button", name="Buat tugas").click()
        expect(teacher.get_by_text("Tugas dibuat.")).to_be_visible()
        expect(teacher.get_by_role("link", name=title)).to_be_visible()
    run.check("Dosen membuat tugas", "Pilih kelas, isi formulir, terbitkan", "Tugas tampil di daftar", create)

    def submit():
        run.open(learner, "/notifikasi")
        expect(learner.get_by_role("link", name=f"Tugas baru: {title}")).to_be_visible()
        run.open(learner, "/tugas")
        learner.get_by_role("link", name=title).click()
        learner.get_by_label("Jawaban").fill("Terlampir.")
        learner.locator("input[type=file]").set_input_files({"name": "hasil.pdf", "mimeType": "application/pdf", "buffer": b"%PDF-1.4 uji"})
        learner.get_by_role("button", name="Kumpulkan tugas").click()
        expect(learner.locator("canvas.confetti")).to_have_count(1)
        expect(learner.get_by_text("Pengumpulan Anda")).to_be_visible()
        expect(learner.get_by_role("button", name="Unduh hasil.pdf")).to_be_visible()
        run.shot(learner, "tugas-mahasiswa")
    run.check("Mahasiswa mengumpulkan tugas", "Buka dari notifikasi, isi jawaban, lampirkan PDF", "Pengumpulan tersimpan dan umpan balik visual tampil", submit)

    def grade():
        run.open(teacher, "/tugas?periksa=1")
        teacher.get_by_role("link", name=title).click()
        teacher.get_by_role("button", name="Lihat pengumpulan Nanda Utami").click()
        expect(teacher.get_by_role("dialog").get_by_text("Terlampir.")).to_be_visible()
        teacher.keyboard.press("Escape")
        teacher.get_by_label("Nilai Nanda Utami").fill("87,5")
        teacher.get_by_label("Feedback Nanda Utami").fill("Rapi dan lengkap")
        run.shot(teacher, "tugas-dosen")
        teacher.get_by_role("button", name="Simpan penilaian").click()
        expect(teacher.get_by_text("1 penilaian disimpan.")).to_be_visible()
        learner.reload()
        expect(learner.get_by_text("Nilai 87,5").first).to_be_visible()
        expect(learner.get_by_text("Rapi dan lengkap")).to_be_visible()
        assert learner.get_by_role("button", name="Perbarui pengumpulan").count() == 0
    run.check("Dosen menilai tugas", "Lihat jawaban, beri 87,5 dan feedback", "Mahasiswa melihat nilai dan feedback, pengumpulan terkunci", grade)

    def photo():
        buffer = io.BytesIO()
        Image.linear_gradient("L").resize((900, 600)).convert("RGB").save(buffer, "PNG")
        run.open(learner, "/profil")
        learner.locator("input[type=file]").set_input_files({"name": "catatan.txt", "mimeType": "text/plain", "buffer": b"x"})
        expect(learner.get_by_text("Gunakan foto JPG, JPEG, atau PNG.")).to_be_visible()
        learner.locator("input[type=file]").set_input_files({"name": "foto.png", "mimeType": "image/png", "buffer": buffer.getvalue()})
        dialog = learner.get_by_role("dialog")
        dialog.get_by_label("Perbesar").fill("1.6")
        dialog.locator("canvas").press("ArrowRight")
        run.shot(learner, "potong-foto")
        dialog.get_by_role("button", name="Simpan foto").click()
        expect(learner.locator("#own-photo img")).to_be_visible()
        run.open(teacher, "/presensi?kelas=1")
        expect(teacher.locator("tbody tr").first.locator(".avatar img")).to_be_visible()
        learner.get_by_role("button", name="Hapus foto").click()
        learner.get_by_role("dialog").get_by_role("button", name="Hapus foto").click()
        expect(learner.locator("#own-photo img")).to_have_count(0)
    run.check("Foto profil", "Tolak berkas teks, potong dan simpan foto, lihat di daftar hadir, hapus", "Foto tampil di navbar dan daftar hadir dosen, lalu terhapus", photo)
    for page in (teacher, learner):
        run.check("Konsol browser alur tugas", "Alur dosen dan mahasiswa di atas", "Tidak ada kesalahan JavaScript", lambda: _clean(page))
        page.context.close()


def gradebook(run, page):
    def automatic():
        """Alur soal ujian: berkas nilai masuk, worker menghitung, laporan jadi."""
        run.open(page, "/otomatisasi#berkas")
        name = f"nilai-{time.strftime('%H%M%S')}.csv"
        text = "Kode MK;Kelas;NIM;Tugas;UTS;UAS\nINF306;A;24010001;90;80;85\nINF306;A;24010002;40;45;50\nINF306;A;00000000;1;1;1\n"
        page.locator("input[type=file]").set_input_files({"name": name, "mimeType": "text/csv", "buffer": text.encode()})
        row = page.locator("tbody tr").filter(has_text=name)
        expect(row.get_by_text("Diproses")).to_be_visible(timeout=20000)
        expect(row.get_by_text("2 dari 3")).to_be_visible()
        with page.expect_download() as download:
            row.get_by_role("button", name="PDF").click()
        assert Path(download.value.path()).read_bytes().startswith(b"%PDF")
        run.shot(page, "berkas-otomatis")
        rows = page.evaluate("async () => (await (await fetch('/api/grades?class_id=7')).json()).data.slice(0, 2).map((row) => [row.final_score, row.letter, row.is_passed])")
        assert rows == [[84, "B", True], [46, "D", False]], rows
        return "84 (B, Lulus) dan 46 (D, Gagal). Laporan terunduh"
    run.check("Berkas nilai diproses worker", "Unggah CSV berisi 2 baris benar dan 1 NIM salah", "Worker menghitung 20/40/40, huruf, status, dan membuat laporan", automatic)


def inbox(run, browser):
    def manage():
        page = run.login(browser, "24010001")
        run.open(page, "/notifikasi")
        items = page.locator(".inbox > li")
        items.first.wait_for()
        total = items.count()
        items.first.get_by_role("button", name="Tandai dibaca").click()
        expect(page.locator(".inbox > li.unread")).to_have_count(total - 1)
        page.get_by_role("button", name="Tandai belum dibaca").first.click()
        expect(page.locator(".inbox > li.unread")).to_have_count(total)
        run.shot(page, "notifikasi")
        items.first.get_by_role("button", name="Hapus").click()
        expect(items).to_have_count(total - 1)
        run.open(page, "/notifikasi")
        items.first.wait_for()
        assert items.count() == total - 1, "Penghapusan tidak tersimpan"
        page.get_by_label("Pilih semua di halaman ini").check()
        page.get_by_role("button", name="Tandai dibaca", exact=True).click()
        page.get_by_role("tab", name="Sudah dibaca").click()
        expect(items).to_have_count(total - 1)
        page.get_by_role("button", name="Hapus semua").click()
        page.get_by_role("dialog").get_by_role("button", name="Hapus semua").click()
        expect(page.get_by_text("Belum ada notifikasi").first).to_be_visible()
        run.open(page, "/notifikasi")
        expect(page.get_by_text("Belum ada notifikasi").first).to_be_visible()
        page.context.close()
        return f"{total} notifikasi dikelola dan terhapus permanen"
    run.check("Kelola notifikasi", "Baca, batal baca, hapus satu, pilih semua, hapus semua, muat ulang", "Semua tindakan tersimpan di database", manage)

    def ring():
        """Peringatan baru berbunyi satu kali dan tidak diulang selama halaman terbuka."""
        teacher, learner = run.login(browser, "0510018801"), run.login(browser, "24010001")
        run.open(learner, "/")
        learner.mouse.click(700, 500)
        learner.evaluate("() => { window.tones = []; addEventListener('bunyi', (event) => window.tones.push(event.detail)); }")
        teacher.evaluate("""async () => {
          const headers = { 'Content-Type': 'application/json', 'X-CSRFToken': document.querySelector('meta[name=csrf-token]').content };
          const meetings = (await (await fetch('/api/attendance/classes/1/meetings')).json()).data.filter((row) => row.status === 'berlangsung').slice(0, 5);
          for (const meeting of meetings) {
            const sheet = (await (await fetch(`/api/attendance/meetings/${meeting.id}`)).json()).data;
            const items = sheet.items.map((row, index) => ({ enrollment_id: row.enrollment_id, status: index ? row.status : 'alpa' }));
            await fetch(`/api/attendance/meetings/${meeting.id}/records`, { method: 'PUT', headers, body: JSON.stringify({ items }) });
          }
        }""")
        learner.wait_for_function("() => window.tones.length > 0", timeout=45000)
        learner.wait_for_timeout(33000)
        tones = learner.evaluate("window.tones")
        teacher.context.close()
        learner.context.close()
        assert len(tones) == 1, tones
        return f"Satu nada {tones[0]} dalam dua putaran pemeriksaan"
    run.check("Alarm kehadiran", "Turunkan kehadiran di bawah 75% saat mahasiswa membuka dashboard", "Notifikasi muncul dan suara berbunyi satu kali", ring)


def appearance(run, browser):
    def themes():
        page = run.login(browser, "24010001", color_scheme="light")
        run.open(page, "/")
        light = page.evaluate("getComputedStyle(document.body).backgroundColor")
        page.get_by_role("button", name="Pakai mode gelap").click()
        dark = page.evaluate("getComputedStyle(document.body).backgroundColor")
        assert light != dark, light
        page.wait_for_timeout(300)
        page.context.close()
        again = run.login(browser, "24010001", color_scheme="light")
        assert again.evaluate("document.documentElement.dataset.theme") == "gelap"
        run.open(again, "/profil")
        again.get_by_text("Ikuti perangkat").click()
        again.wait_for_timeout(300)
        again.context.close()
    run.check("Tema tersimpan", "Ganti ke gelap, keluar, masuk di browser baru", "Tema gelap tetap berlaku karena disimpan di database", themes)

    def motion():
        page = run.login(browser, "0510018801")
        assert page.evaluate("document.documentElement.dataset.motion") == "minimal"
        run.open(page, "/profil")
        page.get_by_text("Tanpa animasi sama sekali").click()
        page.wait_for_timeout(300)
        run.open(page, "/")
        names = page.evaluate("[...document.querySelectorAll('.bar i, #page')].map((node) => getComputedStyle(node).animationName)")
        assert set(names) == {"none"}, names
        run.open(page, "/profil")
        page.get_by_text("Hanya gerakan singkat").click()
        page.wait_for_timeout(300)
        page.context.close()
    run.check("Animasi mengikuti preferensi", "Dosen mulai dari minimal, pilih nonaktif", "Tidak ada animasi setelah dinonaktifkan", motion)

    def roles_by_theme():
        looks = {}
        for username, role in (("admin.demo", "admin"), ("0510018801", "dosen"), ("24010001", "mahasiswa")):
            for scheme in ("light", "dark"):
                page = run.login(browser, username, color_scheme=scheme)
                page.set_viewport_size({"width": 1440, "height": 900})
                run.open(page, "/")
                page.wait_for_timeout(1600)
                run.shot(page, f"dashboard-{role}-{scheme}")
                looks[role, scheme] = page.evaluate("[getComputedStyle(document.querySelector('.hero')).backgroundImage, getComputedStyle(document.querySelector('.sidebar')).backgroundImage + getComputedStyle(document.querySelector('.sidebar')).backgroundColor, getComputedStyle(document.body).backgroundColor].join()")
                page.context.close()
        assert len(set(looks.values())) == 6
        return "Enam tampilan berbeda untuk tiga peran dan dua tema"
    run.check("Identitas visual peran", "Buka dashboard tiga peran pada dua tema", "Setiap peran memiliki warna dan susunan sendiri", roles_by_theme)


def _clean(page):
    unexpected = [text for text in page.problems if not any(code in text for code in ("422", "409", "401"))]  # Berasal dari uji validasi.
    assert not unexpected, unexpected[:3]


def responsive(run, page):
    for width, height in VIEWPORTS:
        def layout():
            page.set_viewport_size({"width": width, "height": height})
            issues = []
            for path in ADMIN_PAGES:
                run.open(page, path)
                found = page.evaluate(OVERFLOW)
                if found:
                    issues.append(f"{path} {found}")
                if path in ("/", "/kelas/1#nilai") and width in (390, 768, 844):
                    page.wait_for_timeout(1200)
                    run.shot(page, f"{'dashboard' if path == '/' else 'nilai'}-{width}x{height}")
            assert not issues, issues
            return f"{len(ADMIN_PAGES)} halaman tanpa overflow"
        run.check(f"Responsif {width}x{height}", f"Buka {len(ADMIN_PAGES)} halaman administrator", "Tidak ada overflow, elemen terpotong, atau tombol di bawah 24 px", layout)

    def navigation():
        page.set_viewport_size({"width": 390, "height": 844})
        run.open(page, "/")
        page.get_by_role("button", name="Buka menu").click()
        page.wait_for_timeout(400)
        run.shot(page, "menu-390")
        page.get_by_role("link", name="Presensi", exact=True).click()
        page.wait_for_url("**/presensi")
        page.set_viewport_size({"width": 1366, "height": 768})
    run.check("Menu seluler", "Buka menu pada 390 px lalu pilih Presensi", "Menu terbuka dan halaman berpindah", navigation)


def roles(run, browser):
    for username, pages, hidden in (("0510018801", ("/", "/kelas", "/kelas/1#nilai", "/kelas/1#pertemuan", "/kelas/1#tugas", "/kelas/1#kehadiran", "/tugas", "/tugas/1", "/mahasiswa",
                                                    "/presensi", "/presensi#rekap", "/laporan", "/alert", "/notifikasi", "/profil"), "Pengguna"),
                                    ("24010001", ("/", "/kelas", "/kelas/1#nilai", "/kelas/1#pertemuan", "/kelas/1#kehadiran", "/kelas/1#tugas", "/tugas", "/tugas/1", "/tugas/4", "/nilai",
                                                    "/presensi", "/alert", "/notifikasi", "/mahasiswa/1", "/profil"), "Laporan")):
        def visit():
            page = run.login(browser, username)
            for width, height in ROLE_VIEWPORTS:
                page.set_viewport_size({"width": width, "height": height})
                for path in pages:
                    run.open(page, path)
                    assert page.get_by_text("Data tidak bisa dimuat").count() == 0, path
                    found = page.evaluate(OVERFLOW)
                    assert not found, (width, path, found)
                    if path in ("/", "/presensi", "/tugas/4") and width == 360:
                        page.wait_for_timeout(900)
                        page.screenshot(path=run.folder / f"{path.strip('/').replace('/', '-') or 'dashboard'}-{username}-360.png", full_page=True)
            assert page.get_by_role("link", name=hidden, exact=True).count() == 0
            assert page.goto(run.base + "/pengaturan").status == 403
            page.problems = [text for text in page.problems if "403" not in text]
            _clean(page)
            page.context.close()
        run.check(f"Tampilan peran {username}", f"Buka {len(pages)} halaman pada {len(ROLE_VIEWPORTS)} ukuran layar dan coba /pengaturan", "Halaman tampil, menu terlarang tidak ada, /pengaturan ditolak 403", visit)


def fallbacks(run, playwright, browser):
    def no_webgl():
        plain = playwright.chromium.launch(args=["--disable-gpu", "--disable-webgl", "--disable-webgl2", "--disable-3d-apis"])
        page = run.login(plain, "admin.demo")
        expect(page.locator(".flat-bars > div")).to_have_count(7)
        assert page.locator("canvas").count() == 3
        run.shot(page, "dashboard-tanpa-webgl")
        plain.close()
    run.check("Fallback tanpa WebGL", "Buka dashboard dengan WebGL dimatikan", "Grafik batang 2D dengan data yang sama tampil", no_webgl)

    def reduced():
        page = run.login(browser, "admin.demo", reduced_motion="reduce")
        page.wait_for_selector(".scene canvas")
        page.wait_for_timeout(800)
        heights = page.evaluate("getComputedStyle(document.querySelector('.scene-label')).transform")
        assert heights != "none"
        page.context.close()
    run.check("Reduced motion", "Buka dashboard dengan prefers-reduced-motion", "Scene tampil langsung tanpa animasi naik", reduced)


def performance(run, page):
    def loading():
        page.set_viewport_size({"width": 1366, "height": 768})
        run.open(page, "/")
        timing = page.evaluate("(() => { const n = performance.getEntriesByType('navigation')[0]; return [n.responseEnd, n.domContentLoadedEventEnd]; })()")
        assert timing[1] < 3000, timing
        return f"HTML {timing[0]:.0f} ms, DOMContentLoaded {timing[1]:.0f} ms"
    run.check("Waktu muat dashboard", "Muat dashboard di server lokal", "DOMContentLoaded di bawah 3 detik", loading)

    def endpoints():
        timings = page.evaluate("""async () => { const out = {}; for (const path of ['/dashboard', '/students', '/attendance', '/grades', '/alerts']) {
          const start = performance.now(); await (await fetch('/api' + path)).text(); out[path] = Math.round(performance.now() - start); } return out; }""")
        assert max(timings.values()) < 1000, timings
        return ", ".join(f"{path} {value} ms" for path, value in timings.items())
    run.check("Waktu respons API", "Panggil lima endpoint utama", "Setiap respons di bawah 1 detik", endpoints)

    def draws(milliseconds):
        page.evaluate("() => { window.drawn = 0; }")
        page.wait_for_timeout(milliseconds)
        return page.evaluate("window.drawn")

    def motion():
        run.open(page, "/")
        page.wait_for_selector(".scene canvas")
        page.evaluate("() => { window.drawn = 0; const original = WebGL2RenderingContext.prototype.drawElements; WebGL2RenderingContext.prototype.drawElements = function (...args) { window.drawn += 1; return original.apply(this, args); }; }")
        page.wait_for_timeout(2000)
        label = page.locator(".scene-label").first
        before = label.evaluate("node => node.style.transform")
        moving = draws(1500)
        after = label.evaluate("node => node.style.transform")
        assert moving > 0 and before != after, (moving, before, after)
        page.get_by_role("button", name="Jeda animasi").click()
        page.mouse.move(5, 5)
        page.wait_for_timeout(1500)
        paused = draws(1500)
        assert paused == 0, paused
        page.get_by_role("button", name="Putar animasi").click()
        page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
        page.wait_for_timeout(600)
        hidden = draws(1500)
        assert hidden == 0, hidden
        return f"Bergerak: {moving} draw call. Dijeda: 0. Di luar layar: 0"
    run.check("Animasi 3D dashboard", "Biarkan diam, klik Jeda animasi, lalu gulir sampai scene tidak terlihat", "Bergerak terus, berhenti saat dijeda dan saat tidak terlihat", motion)


if __name__ == "__main__":
    sys.exit(main())
