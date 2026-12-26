"""Memulihkan database: python scripts/restore_backup.py backups/saas-....zip

Hentikan web dan worker lebih dulu. Seluruh isi database diganti dengan isi backup.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from application import create_app  # noqa: E402
from application.services import backup  # noqa: E402


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return 1
    path = Path(sys.argv[1])
    try:
        manifest = backup.verify(path)
        print(f"Backup {manifest['created_at']} berisi {sum(item['rows'] for item in manifest['tables'].values())} baris. Checksum cocok.")
        if "--yes" not in sys.argv and input("Ketik PULIHKAN untuk mengganti isi database: ").strip() != "PULIHKAN":
            print("Dibatalkan.")
            return 1
        with create_app().app_context():
            backup.restore(path)
    except (OSError, ValueError, KeyError) as error:
        print("Pemulihan gagal:", error)
        return 1
    print("Database dipulihkan.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
