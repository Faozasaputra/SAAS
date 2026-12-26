"""v3: komponen nilai, tugas, riwayat nilai, preferensi, foto, dan import berkas

Data nilai lama (tugas, UTS, UAS) dipindahkan ke komponen setiap kelas sebelum kolom lama dihapus.
MySQL tidak membatalkan DDL saat gagal di tengah jalan, jadi setiap langkah aman diulang.

Revision ID: 9fbd34849a62
Revises: e81f57c4ca98
Create Date: 2026-12-26 04:54:05.258137

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import mysql

revision = '9fbd34849a62'
down_revision = 'e81f57c4ca98'
branch_labels = None
depends_on = None

# kolom lama, kunci bobot, nama komponen, jenis, bobot bawaan, urutan
PARTS = (('assignment', 'grade.weight_assignment', 'Tugas', 'tugas', 20, 1),
         ('midterm', 'grade.weight_midterm', 'UTS', 'uts', 40, 2),
         ('final_exam', 'grade.weight_final', 'UAS', 'uas', 40, 3))


def inspector():
    return sa.inspect(op.get_bind())


def columns(table):
    return {column['name'] for column in inspector().get_columns(table)}


def constraints(table):
    query = sa.text("SELECT constraint_name FROM information_schema.table_constraints "
                    "WHERE table_schema = DATABASE() AND table_name = :name")
    return {row[0] for row in op.get_bind().execute(query, {"name": table})}


def add_table(name, *parts):
    if not inspector().has_table(name):
        op.create_table(name, *parts)


def add_column(table, column):
    if column.name not in columns(table):
        op.add_column(table, column)


def add_index(name, table, fields):
    if str(name) not in {index['name'] for index in inspector().get_indexes(table)}:
        op.create_index(name, table, fields)


def add_constraint(table, name, create):
    if name not in constraints(table):
        create()


def move_grades():
    """Setiap kelas mendapat komponen Tugas, UTS, dan UAS dengan bobot yang berlaku saat ini."""
    if 'assignment' not in columns('grades'):
        return
    bind = op.get_bind()
    run = lambda query, **values: bind.execute(sa.text(query), values)
    stored = dict(run("SELECT `key`, value FROM system_settings WHERE `key` LIKE 'grade.weight%'").all())
    for column, key, name, kind, default, position in PARTS:
        weight = float(stored.get(key, default))
        if weight:
            run("INSERT INTO grade_components (class_id, name, kind, weight, position, created_at, updated_at) "
                "SELECT c.id, :name, :kind, :weight, :position, c.created_at, c.updated_at FROM classes c WHERE NOT EXISTS "
                "(SELECT 1 FROM grade_components g WHERE g.class_id = c.id AND g.name = :name)",
                name=name, kind=kind, weight=weight, position=position)
            run(f"INSERT INTO component_scores (component_id, enrollment_id, score, updated_by, created_at, updated_at) "
                f"SELECT p.id, g.enrollment_id, g.{column}, g.updated_by, g.created_at, g.updated_at FROM grades g "
                f"JOIN enrollments e ON e.id = g.enrollment_id JOIN grade_components p ON p.class_id = e.class_id AND p.name = :name "
                f"WHERE g.{column} IS NOT NULL AND NOT EXISTS "
                f"(SELECT 1 FROM component_scores s WHERE s.component_id = p.id AND s.enrollment_id = g.enrollment_id)", name=name)
        moved = run("SELECT COUNT(*) FROM component_scores s JOIN grade_components p ON p.id = s.component_id WHERE p.name = :name", name=name).scalar()
        expected = run(f"SELECT COUNT({column}) FROM grades").scalar() if weight else 0
        if moved < expected:
            raise RuntimeError(f"Nilai {name} belum pindah semua: {moved} dari {expected}. Kolom lama tidak dihapus.")
        if not weight:  # Komponen berbobot 0% tidak ikut dihitung. Nilainya disimpan di riwayat.
            run(f"INSERT INTO grade_history (enrollment_id, item, old_score, new_score, source, changed_by, created_at) "
                f"SELECT enrollment_id, :name, {column}, NULL, 'komposisi', updated_by, updated_at FROM grades WHERE {column} IS NOT NULL",
                name=f"{name} (bobot 0%)")


def label_notifications():
    op.execute("UPDATE notifications n JOIN alerts a ON a.id = n.alert_id SET n.category = CASE "
               "WHEN a.rule IN ('kehadiran', 'presensi_kosong') THEN 'kehadiran' WHEN a.rule = 'nilai' THEN 'nilai' ELSE 'sistem' END")
    op.execute("UPDATE notifications n JOIN alerts a ON a.id = n.alert_id JOIN classes c ON c.id = a.class_id "
               "JOIN courses m ON m.id = c.course_id SET n.source = LEFT(CONCAT(m.name, ' ', c.code), 120) WHERE n.source IS NULL")


def upgrade():
    add_table('user_preferences',
    sa.Column('user_id', sa.Integer(), autoincrement=False, nullable=False),
    sa.Column('theme', sa.String(length=10), nullable=False),
    sa.Column('motion', sa.String(length=10), nullable=True),
    sa.Column('sound_enabled', sa.Boolean(), nullable=False),
    sa.Column('browser_enabled', sa.Boolean(), nullable=False),
    sa.Column('created_at', sa.DateTime(), nullable=False),
    sa.Column('updated_at', sa.DateTime(), nullable=False),
    sa.CheckConstraint("motion IN ('aktif', 'minimal', 'nonaktif')", name=op.f('ck_user_preferences_motion')),
    sa.CheckConstraint("theme IN ('sistem', 'terang', 'gelap')", name=op.f('ck_user_preferences_theme')),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_user_preferences_user_id'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('user_id', name=op.f('pk_user_preferences'))
    )
    add_table('grade_components',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('class_id', sa.Integer(), nullable=False),
    sa.Column('name', sa.String(length=60), nullable=False),
    sa.Column('kind', sa.String(length=10), nullable=False),
    sa.Column('weight', sa.Numeric(precision=5, scale=2), nullable=False),
    sa.Column('position', sa.SmallInteger(), nullable=False),
    sa.Column('created_at', sa.DateTime(), nullable=False),
    sa.Column('updated_at', sa.DateTime(), nullable=False),
    sa.CheckConstraint("kind IN ('tugas', 'uts', 'uas', 'lainnya')", name=op.f('ck_grade_components_kind')),
    sa.CheckConstraint('weight > 0 AND weight <= 100', name=op.f('ck_grade_components_weight')),
    sa.ForeignKeyConstraint(['class_id'], ['classes.id'], name=op.f('fk_grade_components_class_id'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_grade_components')),
    sa.UniqueConstraint('class_id', 'name', name=op.f('uq_grade_components_class_id_name'))
    )
    add_table('assignments',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('meeting_id', sa.Integer(), nullable=False),
    sa.Column('component_id', sa.Integer(), nullable=True),
    sa.Column('title', sa.String(length=160), nullable=False),
    sa.Column('description', sa.Text(), nullable=True),
    sa.Column('kind', sa.String(length=12), nullable=False),
    sa.Column('weight', sa.Numeric(precision=5, scale=2), nullable=False),
    sa.Column('due_at', sa.DateTime(), nullable=False),
    sa.Column('allow_late', sa.Boolean(), nullable=False),
    sa.Column('status', sa.String(length=10), nullable=False),
    sa.Column('published_at', sa.DateTime(), nullable=True),
    sa.Column('created_by', sa.Integer(), nullable=True),
    sa.Column('created_at', sa.DateTime(), nullable=False),
    sa.Column('updated_at', sa.DateTime(), nullable=False),
    sa.CheckConstraint("kind IN ('tugas', 'kuis', 'praktikum', 'proyek', 'presentasi')", name=op.f('ck_assignments_kind')),
    sa.CheckConstraint("status IN ('draf', 'aktif', 'ditutup')", name=op.f('ck_assignments_status')),
    sa.CheckConstraint('(component_id IS NULL AND weight = 0) OR (component_id IS NOT NULL AND weight > 0)', name=op.f('ck_assignments_component_weight')),
    sa.CheckConstraint('weight BETWEEN 0 AND 100', name=op.f('ck_assignments_weight')),
    sa.ForeignKeyConstraint(['component_id'], ['grade_components.id'], name=op.f('fk_assignments_component_id'), ondelete='RESTRICT'),
    sa.ForeignKeyConstraint(['created_by'], ['users.id'], name=op.f('fk_assignments_created_by'), ondelete='SET NULL'),
    sa.ForeignKeyConstraint(['meeting_id'], ['meetings.id'], name=op.f('fk_assignments_meeting_id'), ondelete='RESTRICT'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_assignments'))
    )
    add_index(op.f('ix_assignments_component_id'), 'assignments', ['component_id'])
    add_index(op.f('ix_assignments_meeting_id'), 'assignments', ['meeting_id'])
    add_index('ix_assignments_status_due', 'assignments', ['status', 'due_at'])

    add_table('component_scores',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('component_id', sa.Integer(), nullable=False),
    sa.Column('enrollment_id', sa.Integer(), nullable=False),
    sa.Column('score', sa.Numeric(precision=5, scale=2), nullable=False),
    sa.Column('updated_by', sa.Integer(), nullable=True),
    sa.Column('created_at', sa.DateTime(), nullable=False),
    sa.Column('updated_at', sa.DateTime(), nullable=False),
    sa.CheckConstraint('score BETWEEN 0 AND 100', name=op.f('ck_component_scores_score')),
    sa.ForeignKeyConstraint(['component_id'], ['grade_components.id'], name=op.f('fk_component_scores_component_id'), ondelete='RESTRICT'),
    sa.ForeignKeyConstraint(['enrollment_id'], ['enrollments.id'], name=op.f('fk_component_scores_enrollment_id'), ondelete='RESTRICT'),
    sa.ForeignKeyConstraint(['updated_by'], ['users.id'], name=op.f('fk_component_scores_updated_by'), ondelete='SET NULL'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_component_scores')),
    sa.UniqueConstraint('component_id', 'enrollment_id', name=op.f('uq_component_scores_component_id_enrollment_id'))
    )
    add_index(op.f('ix_component_scores_enrollment_id'), 'component_scores', ['enrollment_id'])

    add_table('grade_history',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('enrollment_id', sa.Integer(), nullable=False),
    sa.Column('item', sa.String(length=170), nullable=False),
    sa.Column('old_score', sa.Numeric(precision=5, scale=2), nullable=True),
    sa.Column('new_score', sa.Numeric(precision=5, scale=2), nullable=True),
    sa.Column('source', sa.String(length=10), nullable=False),
    sa.Column('changed_by', sa.Integer(), nullable=True),
    sa.Column('created_at', sa.DateTime(), nullable=False),
    sa.CheckConstraint("source IN ('manual', 'tugas', 'berkas', 'komposisi')", name=op.f('ck_grade_history_source')),
    sa.ForeignKeyConstraint(['enrollment_id'], ['enrollments.id'], name=op.f('fk_grade_history_enrollment_id'), ondelete='RESTRICT'),
    sa.ForeignKeyConstraint(['changed_by'], ['users.id'], name=op.f('fk_grade_history_changed_by'), ondelete='SET NULL'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_grade_history'))
    )
    add_index('ix_grade_history_enrollment', 'grade_history', ['enrollment_id', 'id'])

    add_table('submissions',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('assignment_id', sa.Integer(), nullable=False),
    sa.Column('enrollment_id', sa.Integer(), nullable=False),
    sa.Column('answer', sa.Text(), nullable=True),
    sa.Column('link', sa.String(length=500), nullable=True),
    sa.Column('file_path', sa.String(length=160), nullable=True),
    sa.Column('file_name', sa.String(length=160), nullable=True),
    sa.Column('submitted_at', sa.DateTime(), nullable=True),
    sa.Column('score', sa.Numeric(precision=5, scale=2), nullable=True),
    sa.Column('feedback', sa.String(length=1000), nullable=True),
    sa.Column('graded_by', sa.Integer(), nullable=True),
    sa.Column('graded_at', sa.DateTime(), nullable=True),
    sa.Column('created_at', sa.DateTime(), nullable=False),
    sa.Column('updated_at', sa.DateTime(), nullable=False),
    sa.CheckConstraint('score IS NULL OR score BETWEEN 0 AND 100', name=op.f('ck_submissions_score')),
    sa.ForeignKeyConstraint(['assignment_id'], ['assignments.id'], name=op.f('fk_submissions_assignment_id'), ondelete='RESTRICT'),
    sa.ForeignKeyConstraint(['enrollment_id'], ['enrollments.id'], name=op.f('fk_submissions_enrollment_id'), ondelete='RESTRICT'),
    sa.ForeignKeyConstraint(['graded_by'], ['users.id'], name=op.f('fk_submissions_graded_by'), ondelete='SET NULL'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_submissions')),
    sa.UniqueConstraint('assignment_id', 'enrollment_id', name=op.f('uq_submissions_assignment_id_enrollment_id'))
    )
    add_index(op.f('ix_submissions_enrollment_id'), 'submissions', ['enrollment_id'])

    add_column('attendance', sa.Column('arrived_at', sa.Time(), nullable=True))

    add_column('imports', sa.Column('kind', sa.String(length=10), server_default='mahasiswa', nullable=False))
    add_column('imports', sa.Column('source', sa.String(length=10), server_default='web', nullable=False))
    add_column('imports', sa.Column('class_id', sa.Integer(), nullable=True))
    add_column('imports', sa.Column('report', sa.String(length=160), nullable=True))
    add_index(op.f('ix_imports_kind'), 'imports', ['kind'])
    add_constraint('imports', 'fk_imports_class_id', lambda: op.create_foreign_key(op.f('fk_imports_class_id'), 'imports', 'classes', ['class_id'], ['id'], ondelete='SET NULL'))

    add_column('meetings', sa.Column('description', sa.String(length=1000), nullable=True))

    add_column('notifications', sa.Column('category', sa.String(length=12), server_default='sistem', nullable=False))
    add_column('notifications', sa.Column('source', sa.String(length=120), nullable=True))
    add_column('notifications', sa.Column('dedup_key', sa.String(length=120), nullable=True))
    add_constraint('notifications', 'uq_notifications_dedup_key', lambda: op.create_unique_constraint(op.f('uq_notifications_dedup_key'), 'notifications', ['dedup_key']))

    add_column('users', sa.Column('photo', sa.String(length=80), nullable=True))

    add_constraint('notifications', 'ck_notifications_category', lambda: op.create_check_constraint(
        op.f('ck_notifications_category'), 'notifications', "category IN ('kehadiran', 'nilai', 'tugas', 'sistem')"))
    add_constraint('imports', 'ck_imports_kind', lambda: op.create_check_constraint(
        op.f('ck_imports_kind'), 'imports', "kind IN ('mahasiswa', 'nilai', 'presensi')"))
    add_constraint('imports', 'ck_imports_source', lambda: op.create_check_constraint(
        op.f('ck_imports_source'), 'imports', "source IN ('web', 'folder')"))

    move_grades()
    label_notifications()
    for column, *_ in PARTS:
        if f'ck_grades_{column}' in constraints('grades'):
            op.execute(f'ALTER TABLE grades DROP CONSTRAINT ck_grades_{column}')
        if column in columns('grades'):
            op.drop_column('grades', column)


def downgrade():
    """Kembali ke tiga kolom nilai. Tugas, pengumpulan, dan komponen di luar Tugas, UTS, UAS tidak ikut kembali."""
    for column, _, name, *_ in PARTS:
        op.add_column('grades', sa.Column(column, mysql.DECIMAL(precision=5, scale=2), nullable=True))
        op.create_check_constraint(op.f(f'ck_grades_{column}'), 'grades', f'{column} BETWEEN 0 AND 100')
        op.execute(f"UPDATE grades g JOIN component_scores s ON s.enrollment_id = g.enrollment_id "
                   f"JOIN grade_components p ON p.id = s.component_id AND p.name = '{name}' SET g.{column} = s.score")
    for table in ('submissions', 'grade_history', 'component_scores', 'assignments', 'grade_components', 'user_preferences'):
        op.drop_table(table)
    op.drop_column('users', 'photo')
    op.drop_column('attendance', 'arrived_at')
    op.drop_column('meetings', 'description')
    op.execute('ALTER TABLE notifications DROP CONSTRAINT ck_notifications_category')
    op.drop_constraint(op.f('uq_notifications_dedup_key'), 'notifications', type_='unique')
    for column in ('dedup_key', 'source', 'category'):
        op.drop_column('notifications', column)
    for name in ('kind', 'source'):
        op.execute(f'ALTER TABLE imports DROP CONSTRAINT ck_imports_{name}')
    op.drop_constraint(op.f('fk_imports_class_id'), 'imports', type_='foreignkey')
    op.drop_index(op.f('ix_imports_kind'), 'imports')
    for column in ('report', 'class_id', 'source', 'kind'):
        op.drop_column('imports', column)
