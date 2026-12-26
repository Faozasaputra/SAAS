"""Bangun 10 diagram: python drawio/source/build.py [SAAS-D01 ...] [--export]

Ekspor memerlukan draw.io Desktop. Atur DRAWIO bila program tidak ada di PATH.
"""
import csv
import os
import shutil
import subprocess
import sys
from pathlib import Path
from xml.etree import ElementTree as ET

sys.path.insert(0, str(Path(__file__).resolve().parent))
from diagrams import BUILDERS  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]


def main():
    chosen = [arg for arg in sys.argv[1:] if not arg.startswith("--")]
    editable = ROOT / "editable"
    editable.mkdir(exist_ok=True)
    rows, bad, built = [], 0, []
    for index, (name, build) in enumerate(BUILDERS, start=1):
        code = f"SAAS-D{index:02d}"
        if chosen and code not in chosen:
            continue
        pages = build()
        book = ET.Element("mxfile", host="Electron", type="device", pages=str(len(pages)))
        for page in pages:
            assert page.number == code
            page.route()
            book.append(page.xml())
        ET.indent(book)
        path = editable / f"{code}-{name}.drawio"
        ET.ElementTree(book).write(path, encoding="utf-8")
        problems = [text for page in pages for text in page.problems]
        crossings = sum(page.crossings for page in pages)
        bad += bool(problems)
        built.append((path, pages))
        print(f"{code} {pages[0].name}: {[page.size for page in pages]}, {crossings} persilangan" + (" | " + "; ".join(dict.fromkeys(problems)) if problems else ""), flush=True)
        rows.append([code, pages[0].name, " ".join(page.purpose for page in pages), " ".join(page.scope for page in pages), len(pages), path.name, crossings, "Lulus" if not problems else "Gagal"])
    if not chosen:
        with open(ROOT / "index.csv", "w", newline="", encoding="utf-8-sig") as handle:
            writer = csv.writer(handle)
            writer.writerow(["ID", "Nama", "Tujuan", "Ruang lingkup", "Halaman", "Berkas", "Persilangan", "Pemeriksaan"])
            writer.writerows(rows)
    if "--export" in sys.argv:
        for path, pages in built:
            export(path, pages)
    return 1 if bad else 0


def export(path, pages):
    program = os.getenv("DRAWIO") or shutil.which("drawio") or r"C:\Program Files\draw.io\draw.io.exe"
    linux = sys.platform.startswith("linux")

    def run(target, *options):
        target.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run([*(["xvfb-run", "-a"] if linux else []), program, "-x", *options, "-o", str(target), str(path), *(["--no-sandbox"] if linux else [])], check=True, capture_output=True)
        if not target.exists():
            raise RuntimeError(f"Ekspor gagal: {target.name}")

    run(ROOT / "exports" / "PDF" / f"{path.stem}.pdf", "-f", "pdf", "--crop", *(["-a"] if len(pages) > 1 else []))
    for number, _ in enumerate(pages, start=1):
        suffix = f"-Halaman-{number}" if len(pages) > 1 else ""
        run(ROOT / "exports" / "SVG" / f"{path.stem}{suffix}.svg", "-f", "svg", "-p", str(number - 1))
        run(ROOT / "exports" / "PNG" / f"{path.stem}{suffix}.png", "-f", "png", "-s", "2", "-p", str(number - 1))
    if len(pages) > 1:  # Pastikan setiap halaman benar-benar diekspor.
        images = {(ROOT / "exports" / "PNG" / f"{path.stem}-Halaman-{number}.png").read_bytes() for number in range(1, len(pages) + 1)}
        assert len(images) == len(pages), "Ekspor halaman PNG sama"


if __name__ == "__main__":
    sys.exit(main())
