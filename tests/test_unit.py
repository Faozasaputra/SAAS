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
