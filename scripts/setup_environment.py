"""Menyiapkan database, berkas .env, tabel, dan akun administrator pertama.

Dipanggil oleh SETUP.bat. Aman dijalankan ulang: .env yang sudah ada tidak ditimpa.
"""
import argparse
import getpass
import os
import re
import secrets
import subprocess
import sys
from pathlib import Path

import pymysql

ROOT = Path(__file__).resolve().parent.parent
ENV = ROOT / ".env"


def ask(label, default):
    return input(f"{label} [{default}]: ").strip() or default


def create_databases(options):
    connection = pymysql.connect(host=options.host, port=options.port, user=options.admin_user, password=options.admin_password)
    password = secrets.token_urlsafe(18)
    with connection, connection.cursor() as cursor:
        for name in (options.database, f"{options.database}_test"):
            cursor.execute(f"CREATE DATABASE IF NOT EXISTS `{name}` CHARACTER SET utf8mb4")
        for host in ("localhost", "127.0.0.1"):
            cursor.execute("CREATE USER IF NOT EXISTS %s@%s IDENTIFIED BY %s", (options.user, host, password))
            cursor.execute("ALTER USER %s@%s IDENTIFIED BY %s", (options.user, host, password))
            for name in (options.database, f"{options.database}_test"):
                cursor.execute(f"GRANT ALL PRIVILEGES ON `{name}`.* TO %s@%s", (options.user, host))
        cursor.execute("SELECT VERSION()")
        print("Terhubung ke MySQL", cursor.fetchone()[0])
    return password


def write_env(options, password):
    values = {"SECRET_KEY": secrets.token_hex(32), "DB_HOST": options.host, "DB_PORT": str(options.port), "DB_NAME": options.database,
              "DB_USER": options.user, "DB_PASSWORD": password, "TEST_DB_NAME": f"{options.database}_test"}
    lines = []
    for line in (ROOT / ".env.example").read_text(encoding="utf-8").splitlines():
        key = line.split("=", 1)[0]
        lines.append(f"{key}={values[key]}" if key in values else line)
    ENV.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("Berkas .env dibuat.")


def flask(*command, **options):
    return subprocess.run([sys.executable, "-m", "flask", "--app", "run", *command], cwd=ROOT, check=True, **options)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--host")
    parser.add_argument("--port", type=int)
    parser.add_argument("--admin-user")
    parser.add_argument("--database", default="saas_db")
    parser.add_argument("--user", default="saas_user")
    parser.add_argument("--demo", choices=("ya", "tidak"))
    parser.add_argument("--skip-admin", action="store_true")
    options = parser.parse_args()
    if not (re.fullmatch(r"\w{1,40}", options.database) and re.fullmatch(r"\w{1,30}", options.user)):
        parser.error("Nama database dan pengguna hanya boleh berisi huruf, angka, dan garis bawah.")

    if ENV.exists():
        print("Berkas .env sudah ada. Konfigurasi lama dipakai.")
    else:
        print("Masukkan akun MySQL yang bisa membuat database. Akun ini tidak disimpan.")
        options.host = options.host or ask("Host MySQL", "127.0.0.1")
        options.port = options.port or int(ask("Port MySQL", "3306"))
        options.admin_user = options.admin_user or ask("Pengguna MySQL", "root")
        options.admin_password = os.getenv("MYSQL_ADMIN_PASSWORD")
        if options.admin_password is None:
            options.admin_password = getpass.getpass("Kata sandi MySQL (kosongkan bila tidak ada): ")
        try:
            password = create_databases(options)
        except pymysql.MySQLError as error:
            print("Gagal menyiapkan MySQL:", error)
            print("Pastikan layanan MySQL berjalan, lalu ulangi.")
            return 1
        write_env(options, password)

    flask("db", "upgrade")
    flask("init-data")
    demo = options.demo or ask("Isi data contoh untuk presentasi? (ya/tidak)", "ya")
    if demo.lower().startswith("y"):
        flask("seed-demo")
    if not options.skip_admin and ask("Buat akun administrator sendiri? (ya/tidak)", "tidak").lower().startswith("y"):
        flask("create-admin")
    print("\nSelesai. Jalankan START.bat untuk membuka aplikasi.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
