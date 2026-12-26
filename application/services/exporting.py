"""Menulis tabel laporan ke Excel dan PDF."""
import io
from decimal import Decimal
from xml.sax.saxutils import escape

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import CondPageBreak, LongTable, Paragraph, SimpleDocTemplate, Spacer, TableStyle

from ..utils.clock import now

EMERALD, INK, LINE = "0B6B4F", "1F2A28", "D5DBD8"


def _cell(value):
    """Cegah teks dari pengguna dibaca Excel sebagai formula."""
    if isinstance(value, str) and value[:1] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + value
    return value


def _fill_sheet(sheet, table, note):
    sheet.append([table["title"]])
    sheet.append([note])
    sheet["A1"].font = Font(size=14, bold=True, color=INK)
    sheet["A2"].font = Font(size=9, color="5C6B67")
    sheet.append([])
    sheet.append(table["columns"])
    for cell in sheet[4]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor=EMERALD)
        cell.alignment = Alignment(vertical="center", wrap_text=True)
    for row in table["rows"]:
        sheet.append([_cell(value) for value in row])
    for index, column in enumerate(table["columns"], start=1):
        widest = max([len(str(column))] + [len(str(row[index - 1] or "")) for row in table["rows"][:300]])
        sheet.column_dimensions[get_column_letter(index)].width = min(max(widest + 3, 9), 55)
    sheet.freeze_panes = "A5"
    sheet.auto_filter.ref = f"A4:{get_column_letter(len(table['columns']))}{max(sheet.max_row, 4)}"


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
    """Teks sel PDF. Angka desimal memakai koma dan tanpa nol di belakang."""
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
            story += [CondPageBreak(32 * mm), Paragraph(escape(part["title"]), heading)]  # Judul tidak terpisah dari tabelnya.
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


def sheet(title, columns, rows):
    """Berkas isian: judul kolom di baris pertama tanpa hiasan lain agar bisa langsung diunggah kembali.

    Kolom NIM dan telepon disimpan sebagai teks supaya angka nol di depan tidak hilang.
    """
    book = Workbook()
    page = book.active
    page.title = title[:31]
    page.append(columns)
    for row in rows:
        page.append([_cell(value) for value in row])
    for index, cell in enumerate(page[1], start=1):
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor=EMERALD)
        page.column_dimensions[get_column_letter(index)].width = 26 if cell.value == "Nama" else 18
        if cell.value in ("NIM", "Telepon"):
            for line in range(2, max(len(rows), 200) + 2):
                page.cell(line, index).number_format = "@"
    page.freeze_panes = "A2"
    buffer = io.BytesIO()
    book.save(buffer)
    return buffer.getvalue()
