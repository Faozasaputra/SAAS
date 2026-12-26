"""Perintah terminal: flask --app run init-data, create-admin, seed-demo."""
import secrets
import os

import click

from .extensions import db
from .models import AutomationJob, GradeScale, User
from .services import accounts, settings
from .services.automation import DEFAULT_JOBS
from .utils.errors import AppError


def init_data():
    """Aman dijalankan ulang. Baris yang sudah ada tidak diubah."""
    if not db.session.scalar(db.select(GradeScale.id).limit(1)):
        db.session.add_all(GradeScale(letter=letter, min_score=score, is_passing=passing) for letter, score, passing in settings.DEFAULT_SCALE)
    known = set(db.session.scalars(db.select(AutomationJob.code)))
    for code, (name, description, kind, value) in DEFAULT_JOBS.items():
        if code not in known:
            db.session.add(AutomationJob(code=code, name=name, description=description, schedule_type=kind,
                                         run_time=value if kind == "daily" else None,
                                         interval_minutes=value if kind == "interval" else None))
    db.session.commit()


def register(app):
    @app.cli.command("init-data")
    def init_data_command():
        """Isi kategori nilai dan jadwal awal."""
        init_data()
        click.echo("Data awal siap.")

    @app.cli.command("create-admin")
    @click.option("--username", prompt="Nama pengguna admin", default="admin")
    @click.option("--name", prompt="Nama lengkap", default="Administrator")
    @click.password_option("--password", prompt="Kata sandi (minimal 10 karakter, huruf dan angka)")
    def create_admin(username, name, password):
        """Buat akun administrator pertama."""
        try:
            accounts.create(username, name, "admin", password=password, must_change=False)
        except AppError as error:
            raise click.ClickException(" ".join(error.fields.values()) or error.message)
        db.session.commit()
        click.echo(f"Akun {username} dibuat.")

    @app.cli.command("seed-demo")
    def seed_demo_command():
        """Isi data contoh untuk presentasi. Jangan dipakai pada data asli."""
        from .demo import seed
        password = os.getenv("DEMO_PASSWORD") or "Demo-" + secrets.token_hex(4) + "1a"
        try:
            accounts.check_strength(password)
        except AppError as error:
            raise click.ClickException("DEMO_PASSWORD: " + error.fields["password"])
        created = seed(password)
        if not created:
            click.echo("Data contoh sudah ada. Tidak ada yang diubah.")
            return
        click.echo(f"Data contoh dibuat: {created}")
        click.echo(f"Akun: admin.demo, 0510018801 (dosen), 24010001 (mahasiswa). Kata sandi: {password}")

    @app.cli.command("user-count", hidden=True)
    def user_count():
        click.echo(db.session.scalar(db.select(db.func.count(User.id))))
