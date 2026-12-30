"""Menulis tabel laporan ke Excel dan PDF."""
import io
from decimal import Decimal
from xml.sax.saxutils import escape

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import CondPageBreak, LongTable, Paragraph, SimpleDocTemplate, Spacer, TableStyle

from ..utils.clock import now

EMERALD, INK, LINE = "0B6B4F", "1F2A28", "D5DBD8"
FORMULA_HEADER_BG = "164E63"
FORMULA_ROW_BG = "ECFDF5"
FORMULA_ALT_BG = "F8FAFC"
ZEBRA_BG = "F9FBFA"

NON_METRIC_COLUMNS = {"nim", "nidn", "telepon", "angkatan", "baris", "kode mk"}
SUMMABLE_COLUMNS = {
    "pertemuan",
    "hadir",
    "izin",
    "sakit",
    "alpa",
    "peserta",
    "nilai lengkap",
    "lulus",
    "gagal",
    "kelas semester aktif",
    "terdeteksi",
    "percobaan",
    "durasi (ms)",
}
NUMERIC_HINT_COLUMNS = {
    *SUMMABLE_COLUMNS,
    "nilai akhir",
    "rata-rata",
    "kehadiran (%)",
}


class Formula(str):
    """Penanda rumus Excel tepercaya yang dibuat internal oleh sistem.

    - Di Excel (.xlsx): ditulis langsung sebagai rumus aktif (=IF..., =AVERAGE..., =SUM...).
    - Di PDF (.pdf): memakai `display` agar dokumen cetak tetap menampilkan nilai hasil hitungan.
    """

    def __new__(cls, expr, display=None, num_format=None):
        obj = super().__new__(cls, expr)
        obj.display = display
        obj.num_format = num_format
        return obj


def _cell(value):
    """Cegah teks dari pengguna dibaca Excel sebagai formula, namun izinkan objek Formula internal."""
    if isinstance(value, Formula):
        return str(value)
    if isinstance(value, str) and value[:1] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + value
    return value


def _is_numeric_column(col_name, col_idx, rows):
    lower = col_name.strip().lower()
    if lower in NON_METRIC_COLUMNS:
        return False
    if lower in NUMERIC_HINT_COLUMNS:
        return True
    values = [
        row[col_idx]
        for row in rows
        if col_idx < len(row) and row[col_idx] is not None and row[col_idx] != ""
    ]
    if not values:
        return False
    for val in values:
        if isinstance(val, Formula):
            if val.num_format in ("0.00", "0.0", "#,##0", "0") or isinstance(val.display, (int, float, Decimal)):
                continue
            return False
        if not (isinstance(val, (int, float, Decimal)) and not isinstance(val, bool)):
            return False
    return True


def _append_report_formulas(sheet, table, data_start_row, data_end_row):
    """Menambahkan blok ringkasan rumus otomatis Excel (=SUM, =AVERAGE, =MAX, =MIN, =COUNTIF, =COUNTA)
    di bawah baris data utama.
    """
    rows = table["rows"]
    columns = table["columns"]
    if not rows or not columns or data_end_row < data_start_row:
        return

    col_count = len(columns)
    thin_border = Border(
        top=Side(style="thin", color=LINE),
        bottom=Side(style="thin", color=LINE),
        left=Side(style="hair", color=LINE),
        right=Side(style="hair", color=LINE),
    )

    numeric_indices = [
        idx for idx, name in enumerate(columns) if _is_numeric_column(str(name), idx, rows)
    ]
    summable_indices = [
        idx for idx in numeric_indices if str(columns[idx]).strip().lower() in SUMMABLE_COLUMNS
    ]

    sheet.append([])
    section_row = sheet.max_row + 1
    sheet.cell(section_row, 1, "RINGKASAN OTOMATIS (RUMUS EXCEL)").font = Font(
        size=10, bold=True, color=FORMULA_HEADER_BG
    )

    first_col_letter = get_column_letter(1)
    counta_expr = f"COUNTA({first_col_letter}{data_start_row}:{first_col_letter}{data_end_row})"

    def style_formula_row(row_idx, fill_hex=FORMULA_ROW_BG, num_fmt=None):
        fill = PatternFill("solid", fgColor=fill_hex)
        for c_idx in range(1, col_count + 1):
            cell = sheet.cell(row_idx, c_idx)
            cell.fill = fill
            cell.border = thin_border
            if c_idx == 1:
                cell.font = Font(bold=True, color=INK)
            elif isinstance(cell.value, str) and cell.value.startswith("="):
                cell.font = Font(bold=True, color=EMERALD)
                if num_fmt:
                    cell.number_format = num_fmt

    # 1. Baris TOTAL / JUMLAH DATA
    total_row = [None] * col_count
    total_row[0] = "Total / Jumlah Data"
    if col_count >= 2 and 1 not in summable_indices:
        total_row[1] = Formula(f"={counta_expr}")
    for idx in summable_indices:
        col_let = get_column_letter(idx + 1)
        total_row[idx] = Formula(f"=SUM({col_let}{data_start_row}:{col_let}{data_end_row})")
    sheet.append([_cell(v) for v in total_row])
    style_formula_row(sheet.max_row, FORMULA_ROW_BG, "#,##0.##")

    # 2. Baris RATA-RATA, NILAI TERTINGGI, NILAI TERENDAH bila terdapat kolom numerik
    if numeric_indices:
        stat_specs = (
            ("Rata-rata", "AVERAGE", FORMULA_ALT_BG, True, "0.00"),
            ("Nilai Tertinggi (Max)", "MAX", FORMULA_ROW_BG, False, "0.##"),
            ("Nilai Terendah (Min)", "MIN", FORMULA_ALT_BG, False, "0.##"),
        )
        for label, fn_name, bg_hex, round_val, fmt in stat_specs:
            stat_row = [None] * col_count
            stat_row[0] = label
            for idx in numeric_indices:
                col_let = get_column_letter(idx + 1)
                rng = f"{col_let}{data_start_row}:{col_let}{data_end_row}"
                expr = f"ROUND({fn_name}({rng}), 2)" if round_val else f"{fn_name}({rng})"
                stat_row[idx] = Formula(f"=IFERROR({expr}, 0)")
            sheet.append([_cell(v) for v in stat_row])
            style_formula_row(sheet.max_row, bg_hex, fmt)

    # 3. Rekapitulasi Kategori berbasis =COUNTIF(...) otomatis sesuai kolom Status / Huruf
    lower_cols = {str(name).strip().lower(): idx for idx, name in enumerate(columns)}
    category_formulas = []

    if "huruf" in lower_cols:
        h_let = get_column_letter(lower_cols["huruf"] + 1)
        h_rng = f"{h_let}{data_start_row}:{h_let}{data_end_row}"
        for letter in ("A", "B", "C", "D", "E"):
            category_formulas.append((f"Jumlah Nilai {letter}", f'=COUNTIF({h_rng}, "{letter}")', "#,##0"))

    if "status" in lower_cols:
        s_idx = lower_cols["status"]
        s_let = get_column_letter(s_idx + 1)
        s_rng = f"{s_let}{data_start_row}:{s_let}{data_end_row}"
        title_lower = str(table.get("title", "")).lower()

        if "nilai" in title_lower:
            category_formulas += [
                ("Jumlah Lulus", f'=COUNTIF({s_rng}, "Lulus")', "#,##0"),
                ("Jumlah Gagal", f'=COUNTIF({s_rng}, "Gagal")', "#,##0"),
                ("Belum Lengkap", f'=COUNTIF({s_rng}, "Belum lengkap")', "#,##0"),
                (
                    "Persentase Kelulusan (%)",
                    f'=IF({counta_expr}>0, ROUND(COUNTIF({s_rng}, "Lulus")/{counta_expr}*100, 2), 0)',
                    "0.00",
                ),
            ]
        elif "daftar hadir" in title_lower:
            category_formulas += [
                ("Total Hadir", f'=COUNTIF({s_rng}, "Hadir")', "#,##0"),
                ("Total Izin", f'=COUNTIF({s_rng}, "Izin")', "#,##0"),
                ("Total Sakit", f'=COUNTIF({s_rng}, "Sakit")', "#,##0"),
                ("Total Alpa", f'=COUNTIF({s_rng}, "Alpa")', "#,##0"),
                (
                    "Persentase Kehadiran (%)",
                    f'=IF({counta_expr}>0, ROUND(COUNTIF({s_rng}, "Hadir")/{counta_expr}*100, 1), 0)',
                    "0.0",
                ),
            ]
        elif "presensi" in title_lower:
            category_formulas += [
                ("Memenuhi Batas (OK)", f'=COUNTIF({s_rng}, "OK")', "#,##0"),
                ("Status Peringatan", f'=COUNTIF({s_rng}, "Peringatan")', "#,##0"),
                ("Status Peringatan Kritis", f'=COUNTIF({s_rng}, "Peringatan kritis")', "#,##0"),
            ]
        elif "mahasiswa" in title_lower or "dosen" in title_lower:
            category_formulas += [
                ("Status Aktif", f'=COUNTIF({s_rng}, "aktif")', "#,##0"),
                ("Status Cuti", f'=COUNTIF({s_rng}, "cuti")', "#,##0"),
                ("Status Nonaktif", f'=COUNTIF({s_rng}, "nonaktif")', "#,##0"),
            ]
        else:
            seen_statuses = []
            for r in rows:
                val = r[s_idx] if s_idx < len(r) else None
                raw_val = val.display if isinstance(val, Formula) else val
                if isinstance(raw_val, str) and raw_val and raw_val not in seen_statuses:
                    seen_statuses.append(raw_val)
            for st in seen_statuses[:5]:
                safe_st = st.replace('"', '""')
                category_formulas.append((f"Status {st}", f'=COUNTIF({s_rng}, "{safe_st}")', "#,##0"))

    for idx_cat, (cat_label, cat_formula, fmt) in enumerate(category_formulas):
        cat_row = [None] * col_count
        cat_row[0] = cat_label
        target_col = 1 if col_count >= 2 else 0
        cat_row[target_col] = Formula(cat_formula)
        sheet.append([_cell(v) for v in cat_row])
        style_formula_row(
            sheet.max_row,
            FORMULA_ROW_BG if idx_cat % 2 == 0 else FORMULA_ALT_BG,
            fmt,
        )


def _fill_sheet(sheet, table, note):
    sheet.append([table["title"]])
    sheet.append([note])
    sheet["A1"].font = Font(size=14, bold=True, color=INK)
    sheet["A2"].font = Font(size=9, color="5C6B67")
    sheet.append([])
    sheet.append(table["columns"])

    header_fill = PatternFill("solid", fgColor=EMERALD)
    formula_cell_fill = PatternFill("solid", fgColor=FORMULA_ROW_BG)
    zebra_fill = PatternFill("solid", fgColor=ZEBRA_BG)
    grid_border = Border(
        bottom=Side(style="thin", color=LINE),
        left=Side(style="hair", color=LINE),
        right=Side(style="hair", color=LINE),
    )

    for cell in sheet[4]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = header_fill
        cell.alignment = Alignment(vertical="center", wrap_text=True)

    data_start_row = 5
    for row_offset, row in enumerate(table["rows"]):
        row_idx = data_start_row + row_offset
        sheet.append([_cell(value) for value in row])
        for c_idx, value in enumerate(row, start=1):
            cell = sheet.cell(row_idx, c_idx)
            cell.border = grid_border
            if isinstance(value, Formula):
                cell.fill = formula_cell_fill
                cell.font = Font(bold=True, color=EMERALD)
                if value.num_format:
                    cell.number_format = value.num_format
            elif row_offset % 2 == 1:
                cell.fill = zebra_fill

    data_end_row = max(sheet.max_row, 4)

    # Filter otomatis hanya mencakup baris data utama agar blok ringkasan di bawah tetap rapi
    sheet.freeze_panes = "A5"
    sheet.auto_filter.ref = f"A4:{get_column_letter(len(table['columns']))}{data_end_row}"

    if table["rows"]:
        _append_report_formulas(sheet, table, data_start_row, data_end_row)

    for index, column in enumerate(table["columns"], start=1):
        sample_lengths = [len(str(column))]
        for row in table["rows"][:300]:
            val = row[index - 1] if index - 1 < len(row) else ""
            shown_val = val.display if isinstance(val, Formula) else val
            sample_lengths.append(len(str(shown_val or "")))
        widest = max(sample_lengths)
        if index == 1:
            widest = max(widest, 26)
        sheet.column_dimensions[get_column_letter(index)].width = min(max(widest + 4, 11), 55)


def to_xlsx(table, institution, sections=()):
    """Tabel utama di lembar Laporan. Setiap tabel tambahan mendapat lembar sendiri."""
    book = Workbook()
    book.active.title = "Laporan"
    _fill_sheet(book.active, table, f"{institution}. {table['subtitle']} Dibuat {now():%d-%m-%Y %H:%M}.")
    for part in sections:
        _fill_sheet(book.create_sheet(part["title"][:31]), part, part.get("subtitle", ""))
    buffer = io.BytesIO()
    book.save(buffer)
    return buffer.getvalue()


def _shown(value):
    """Teks sel PDF. Untuk Formula, memakai nilai display hasil hitungan agar PDF tidak menampilkan teks rumus mentah."""
    if isinstance(value, Formula):
        value = value.display
    if value is None:
        return ""
    return f"{value:.2f}".rstrip("0").rstrip(".").replace(".", ",") if isinstance(value, (float, Decimal)) else str(value)


def _plain_table(columns, rows, width):
    head = ParagraphStyle("head", fontName="Helvetica-Bold", fontSize=8, leading=10, textColor=colors.white)
    body = ParagraphStyle("body", fontName="Helvetica", fontSize=8, leading=10, textColor=colors.HexColor("#" + INK))
    weights = [min(max([len(str(column))] + [len(_shown(row[i])) for row in rows[:200]]), 42) + 3
               for i, column in enumerate(columns)]
    total = sum(weights)
    data = [[Paragraph(escape(str(column)), head) for column in columns]]
    data += [[Paragraph(escape(_shown(value)), body) for value in row] for row in rows]
    grid = LongTable(data, colWidths=[width * weight / total for weight in weights], repeatRows=1)
    grid.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#" + EMERALD)),
        ("LINEBELOW", (0, 0), (-1, -1), 0.4, colors.HexColor("#" + LINE)),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 4), ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    return grid


def to_pdf(table, institution, sections=()):
    """sections: tabel tambahan dengan bentuk yang sama."""
    buffer = io.BytesIO()
    page = landscape(A4)
    document = SimpleDocTemplate(buffer, pagesize=page, leftMargin=16 * mm, rightMargin=16 * mm, topMargin=16 * mm,
                                 bottomMargin=16 * mm, title=table["title"], author=institution)
    ink = colors.HexColor("#" + INK)
    title = ParagraphStyle("title", fontName="Helvetica-Bold", fontSize=16, leading=20, textColor=ink)
    heading = ParagraphStyle("heading", fontName="Helvetica-Bold", fontSize=11, leading=15, textColor=ink, spaceBefore=12, spaceAfter=5)
    note = ParagraphStyle("note", fontName="Helvetica", fontSize=9, leading=12, textColor=colors.HexColor("#5C6B67"))
    story = [Paragraph(escape(table["title"]), title), Paragraph(escape(f"{institution}. {table['subtitle']}"), note), Spacer(1, 6 * mm)]
    for index, part in enumerate((table, *sections)):
        if index:
            story += [CondPageBreak(32 * mm), Paragraph(escape(part["title"]), heading)]
        story.append(_plain_table(part["columns"], part["rows"], document.width) if part["rows"]
                     else Paragraph("Tidak ada data untuk laporan ini.", note))
    printed = f"Dibuat {now():%d-%m-%Y %H:%M} WIB"

    def footer(canvas, _):
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(colors.HexColor("#5C6B67"))
        canvas.drawString(16 * mm, 9 * mm, printed)
        canvas.drawRightString(page[0] - 16 * mm, 9 * mm, f"Halaman {canvas.getPageNumber()}")

    document.build(story, onFirstPage=footer, onLaterPages=footer)
    return buffer.getvalue()


def _add_template_formula_sheet(book, main_title, columns, max_data_row, extra_metrics=()):
    """Menambahkan lembar ke-2 berisi ringkasan rumus Excel lintas-lembar pada berkas template isian."""
    summary = book.create_sheet("Ringkasan Rumus")
    summary.append([f"Ringkasan Otomatis — {main_title}"])
    summary.append(["Nilai di bawah ini dihitung otomatis oleh rumus Excel saat Anda mengisi lembar pertama."])
    summary["A1"].font = Font(size=13, bold=True, color=INK)
    summary["A2"].font = Font(size=9, color="5C6B67")
    summary.append([])
    summary.append(["Indikator", "Nilai Otomatis"])
    for cell in summary[4]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor=FORMULA_HEADER_BG)

    safe_sheet = f"'{main_title[:31]}'"
    summary.append(["Jumlah Baris Terisi", f"=COUNTA({safe_sheet}!A2:A{max_data_row})"])

    lower_cols = {str(c).strip().lower(): idx + 1 for idx, c in enumerate(columns)}
    if "status" in lower_cols and not extra_metrics:
        st_let = get_column_letter(lower_cols["status"])
        rng = f"{safe_sheet}!{st_let}2:{st_let}{max_data_row}"
        for st_label in ("aktif", "cuti", "nonaktif", "lulus"):
            summary.append([f"Status {st_label.title()}", f'=COUNTIF({rng}, "{st_label}")'])

    for metric_label, formula_str in extra_metrics:
        summary.append([metric_label, formula_str])

    for r_idx in range(5, summary.max_row + 1):
        summary.cell(r_idx, 1).font = Font(bold=True, color=INK)
        val_cell = summary.cell(r_idx, 2)
        val_cell.font = Font(bold=True, color=EMERALD)
        val_cell.fill = PatternFill("solid", fgColor=FORMULA_ROW_BG if r_idx % 2 == 1 else FORMULA_ALT_BG)

    summary.column_dimensions["A"].width = 34
    summary.column_dimensions["B"].width = 22


def sheet(title, columns, rows, formula_columns=(), summary_metrics=()):
    """Berkas isian: judul kolom di baris pertama tanpa hiasan lain agar bisa langsung diunggah kembali."""
    book = Workbook()
    page = book.active
    clean_title = title[:31]
    page.title = clean_title
    page.append(columns)
    formula_col_set = set(formula_columns)

    for row in rows:
        page.append([_cell(value) for value in row])

    for index, cell in enumerate(page[1], start=1):
        is_formula_col = cell.value in formula_col_set
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor=FORMULA_HEADER_BG if is_formula_col else EMERALD)
        page.column_dimensions[get_column_letter(index)].width = (
            26 if cell.value == "Nama" else (22 if is_formula_col else 18)
        )
        if cell.value in ("NIM", "Telepon"):
            for line in range(2, max(len(rows), 200) + 2):
                page.cell(line, index).number_format = "@"
        elif is_formula_col:
            for line in range(2, len(rows) + 2):
                f_cell = page.cell(line, index)
                f_cell.fill = PatternFill("solid", fgColor=FORMULA_ROW_BG)
                f_cell.font = Font(bold=True, color=EMERALD)

    page.freeze_panes = "A2"
    max_data_row = max(len(rows) + 1, 201)
    _add_template_formula_sheet(book, clean_title, columns, max_data_row, summary_metrics)

    buffer = io.BytesIO()
    book.save(buffer)
    return buffer.getvalue()
