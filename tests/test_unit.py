from datetime import date
from decimal import Decimal
from types import SimpleNamespace

import pytest

from application.permissions import PERMISSIONS, can, permissions_of
from application.services import settings
from application.services.attendance import percentage, risk_level, zone
from application.services.grading import classify, final_score
from application.services.notifications import retry_delay
from application.utils.clock import semester_number
from application.utils.errors import ValidationError
from application.utils.validation import Bool, Dec, Int, ListOf, Str, validate

WEIGHTS = (20, 40, 40)


@pytest.mark.parametrize("parts, expected", [
    ((80, 70, 90), "80.00"), ((100, 100, 100), "100.00"), ((0, 0, 0), "0.00"),
    ((Decimal("77.77"), Decimal("66.66"), Decimal("88.88")), "77.77"), ((Decimal("0.03"), Decimal("0.01"), 0), "0.01"),
])
def test_nilai_akhir_mengikuti_bobot(parts, expected):
    assert final_score(zip(parts, WEIGHTS)) == Decimal(expected)


def test_nilai_akhir_kosong_bila_komponen_belum_lengkap():
    assert final_score(zip((80, None, 90), WEIGHTS)) is None
    assert final_score([]) is None


@pytest.mark.parametrize("score, letter, passed", [
    ("85", "A", True), ("84.99", "B", True), ("70", "B", True), ("56", "C", True), ("55.99", "D", False), ("0", "E", False)])
def test_konversi_huruf_di_batas_kategori(score, letter, passed):
    assert classify(Decimal(score), settings.scales()) == (letter, passed)


@pytest.mark.parametrize("present, held, expected", [(6, 8, 75), (7, 10, 70), (8, 10, 80), (0, 5, 0), (0, 0, None)])
def test_persentase_kehadiran(present, held, expected):
    assert percentage(present, held) == expected


def test_persentase_tidak_dibulatkan_sebelum_ditampilkan():
    assert percentage(2, 3) == 200 / 3


@pytest.mark.parametrize("present, held, risk, color", [
    (6, 8, None, "mendekati"), (3, 4, None, "mendekati"), (7, 10, "warning", "kurang"), (8, 10, None, "aman"), (23, 31, "warning", "kurang"),
    (7496, 10000, "warning", "kurang"), (5, 10, "warning", "kurang"), (4, 10, "critical", "kurang"), (0, 0, None, None)])
def test_batas_kehadiran_memakai_nilai_tanpa_pembulatan(present, held, risk, color):
    """7496 dari 10000 tampil sebagai 75,0% bila dibulatkan, tetapi tetap di bawah batas."""
    assert (risk_level(present, held), zone(present, held)) == (risk, color)


def test_semester_tempuh_mengikuti_aturan_angkatan():
    assert semester_number(2024, date(2026, 9, 1)) == 5
    assert semester_number(2024, date(2027, 2, 1)) == 6
    assert semester_number(2030, date(2026, 9, 1)) is None


def test_jeda_retry_berlipat_dua():
    assert [retry_delay(i).seconds // 60 for i in (1, 2, 3, 4)] == [5, 10, 20, 40]


def test_validasi_menolak_input_salah():
    schema = {"name": Str(required=True, max=5), "age": Int(min=1), "score": Dec(min=0, max=100), "mail": Str(email=True), "ok": Bool()}
    with pytest.raises(ValidationError) as caught:
        validate(schema, {"name": "terlalu panjang", "age": "x", "score": "101", "mail": "salah", "ok": "mungkin"})
    assert set(caught.value.fields) == {"name", "age", "score", "mail", "ok"}
    with pytest.raises(ValidationError):
        validate({"score": Dec(min=0, max=100)}, {"score": "NaN"})
    with pytest.raises(ValidationError):
        validate({"items": ListOf({"id": Int(required=True)})}, {"items": [{"id": 1}, {}]})


def test_validasi_menerima_koma_desimal_dan_membuang_kunci_asing():
    assert validate({"score": Dec(min=0, max=100)}, {"score": "80,5", "role": "admin"}) == {"score": Decimal("80.50")}


def test_matriks_izin():
    student = SimpleNamespace(role="mahasiswa", is_authenticated=True)
    assert not can(student, "grades.write") and can(student, "grades.read")
    assert set(PERMISSIONS) - set(permissions_of("admin")) == {"submissions.write"}
    assert "settings.manage" not in permissions_of("dosen")


def test_total_bobot_harus_100():
    with pytest.raises(ValidationError):
        settings.update({"grade.weight_assignment": "30"})
    settings.update({"grade.weight_assignment": "30", "grade.weight_midterm": "30"})
    assert settings.get("grade.weight_assignment") == 30


def test_excel_menyertakan_rumus_otomatis_dan_tetap_aman_dari_injeksi():
    import io
    from openpyxl import load_workbook
    from application.services import exporting, gradebook, tabular

    # 1. Laporan Nilai berisi rumus AVERAGE, MAX, MIN, COUNTA, dan COUNTIF sekaligus menolak injeksi teks pengguna
    report_bytes = exporting.to_xlsx(
        {
            "title": "Laporan Nilai",
            "subtitle": "Kelas Uji.",
            "columns": ["Kelas", "NIM", "Nama", "Tugas", "UTS", "UAS", "Nilai akhir", "Huruf", "Status"],
            "rows": [
                ["IF101 A", "2401", "=HYPERLINK(\"x\")", 80, 75, 90, 81.5, "B", "Lulus"],
                ["IF101 A", "2402", "Mahasiswa Dua", 50, 45, 40, 44.0, "E", "Gagal"],
            ],
        },
        "Kampus Contoh",
    )
    wb = load_workbook(io.BytesIO(report_bytes))
    ws = wb["Laporan"]
    assert ws["C5"].value == "'=HYPERLINK(\"x\")"
    all_cells = [str(c) for row in ws.iter_rows(values_only=True) for c in row if c is not None]
    assert any(c.startswith("=COUNTA(") for c in all_cells)
    assert any("AVERAGE(" in c and c.startswith("=") for c in all_cells)
    assert any("MAX(" in c and c.startswith("=") for c in all_cells)
    assert any("MIN(" in c and c.startswith("=") for c in all_cells)
    assert any('COUNTIF(' in c and '"Lulus"' in c for c in all_cells)

    # 2. Template isian nilai memiliki rumus per baris (Nilai Akhir, Nilai Huruf, Kelulusan) & lembar Ringkasan Rumus
    comps = [
        SimpleNamespace(name="Tugas", weight=Decimal("20")),
        SimpleNamespace(name="UTS", weight=Decimal("40")),
        SimpleNamespace(name="UAS", weight=Decimal("40")),
    ]
    scales = [
        SimpleNamespace(letter="A", min_score=Decimal("85"), is_passing=True),
        SimpleNamespace(letter="B", min_score=Decimal("70"), is_passing=True),
        SimpleNamespace(letter="C", min_score=Decimal("56"), is_passing=True),
        SimpleNamespace(letter="D", min_score=Decimal("45"), is_passing=False),
        SimpleNamespace(letter="E", min_score=Decimal("0"), is_passing=False),
    ]
    final_f, letter_f, pass_f = gradebook._build_grade_excel_formulas(comps, scales, row_num=2, first_comp_col=5)
    assert final_f == '=IF(COUNT(E2:G2)=3, ROUND((E2*20+F2*40+G2*40)/100, 2), "")'
    assert letter_f.startswith("=IF(H2=")
    assert '"Lulus"' in pass_f and '"Gagal"' in pass_f

    tpl_bytes = exporting.sheet(
        "Nilai",
        ["Kode MK", "Kelas", "NIM", "Nama", "Tugas", "UTS", "UAS", "Nilai Akhir (Otomatis)", "Nilai Huruf (Otomatis)", "Kelulusan (Otomatis)"],
        [["IF101", "A", "24010001", "Mahasiswa 1", 80, 75, 90, final_f, letter_f, pass_f]],
        formula_columns=("Nilai Akhir (Otomatis)", "Nilai Huruf (Otomatis)", "Kelulusan (Otomatis)"),
    )
    tpl_wb = load_workbook(io.BytesIO(tpl_bytes))
    assert tpl_wb.sheetnames == ["Nilai", "Ringkasan Rumus"]
    assert tpl_wb["Nilai"]["H2"].value.startswith("=IF(COUNT(E2:G2)=3")
    assert str(tpl_wb["Ringkasan Rumus"]["B5"].value).startswith("=COUNTA(")
    # Tetap terbaca bersih oleh tabular.read saat diunggah kembali
    parsed_df = tabular.read("isian-nilai.xlsx", tpl_bytes)
    assert list(parsed_df["NIM"]) == ["24010001"]
