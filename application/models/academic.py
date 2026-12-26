from ..extensions import db
from ..utils.clock import now
from .base import Timestamps, fk, one_of

MEETING_STATUS = ("terjadwal", "berlangsung", "batal")
ATTENDANCE_STATUS = ("hadir", "izin", "sakit", "alpa")
COMPONENT_KINDS = ("tugas", "uts", "uas", "lainnya")
ASSIGNMENT_KINDS = ("tugas", "kuis", "praktikum", "proyek", "presentasi")
ASSIGNMENT_STATUS = ("draf", "aktif", "ditutup")
GRADE_SOURCES = ("manual", "tugas", "berkas", "komposisi")


class Semester(Timestamps, db.Model):
    __tablename__ = "semesters"
    __table_args__ = (db.CheckConstraint("end_date > start_date", name="dates"),)
    id = db.Column(db.Integer, primary_key=True)
    code = db.Column(db.String(10), nullable=False, unique=True)
    name = db.Column(db.String(60), nullable=False)
    start_date = db.Column(db.Date, nullable=False)
    end_date = db.Column(db.Date, nullable=False)
    is_active = db.Column(db.Boolean, nullable=False, default=False, index=True)

    classes = db.relationship("Class", back_populates="semester", passive_deletes="all")


class Course(Timestamps, db.Model):
    __tablename__ = "courses"
    __table_args__ = (db.CheckConstraint("credits BETWEEN 1 AND 6", name="credits"),)
    id = db.Column(db.Integer, primary_key=True)
    code = db.Column(db.String(20), nullable=False, unique=True)
    name = db.Column(db.String(120), nullable=False, index=True)
    credits = db.Column(db.SmallInteger, nullable=False)
    is_active = db.Column(db.Boolean, nullable=False, default=True)

    classes = db.relationship("Class", back_populates="course", passive_deletes="all")


class Class(Timestamps, db.Model):
    __tablename__ = "classes"
    __table_args__ = (
        db.UniqueConstraint("course_id", "semester_id", "code"),
        db.CheckConstraint("capacity BETWEEN 1 AND 500", name="capacity"),
    )
    id = db.Column(db.Integer, primary_key=True)
    course_id = fk("courses.id")
    semester_id = fk("semesters.id", index=True)
    lecturer_id = fk("lecturers.id", index=True)
    code = db.Column(db.String(10), nullable=False)
    room = db.Column(db.String(40))
    schedule = db.Column(db.String(60))
    capacity = db.Column(db.SmallInteger, nullable=False, default=40)

    course = db.relationship("Course", back_populates="classes")
    semester = db.relationship("Semester", back_populates="classes")
    lecturer = db.relationship("Lecturer", back_populates="classes")
    enrollments = db.relationship("Enrollment", back_populates="klass", passive_deletes="all")
    meetings = db.relationship("Meeting", back_populates="klass", order_by="Meeting.number", passive_deletes="all")
    components = db.relationship("GradeComponent", back_populates="klass", order_by="GradeComponent.position",
                                 cascade="all, delete-orphan", passive_deletes=True)

    @property
    def label(self):
        return f"{self.course.name} {self.code}"


class Enrollment(Timestamps, db.Model):
    __tablename__ = "enrollments"
    __table_args__ = (db.UniqueConstraint("class_id", "student_id"),)
    id = db.Column(db.Integer, primary_key=True)
    class_id = fk("classes.id")
    student_id = fk("students.id", index=True)

    klass = db.relationship("Class", back_populates="enrollments")
    student = db.relationship("Student", back_populates="enrollments")
    grade = db.relationship("Grade", back_populates="enrollment", uselist=False, passive_deletes="all")
    attendance = db.relationship("Attendance", back_populates="enrollment", passive_deletes="all")
    scores = db.relationship("ComponentScore", back_populates="enrollment", passive_deletes="all")


class Meeting(Timestamps, db.Model):
    __tablename__ = "meetings"
    __table_args__ = (
        db.UniqueConstraint("class_id", "number"),
        db.CheckConstraint("number BETWEEN 1 AND 32", name="number"),
        one_of("status", MEETING_STATUS, "status"),
    )
    id = db.Column(db.Integer, primary_key=True)
    class_id = fk("classes.id")
    number = db.Column(db.SmallInteger, nullable=False)
    date = db.Column(db.Date, nullable=False, index=True)
    topic = db.Column(db.String(160))
    description = db.Column(db.String(1000))
    status = db.Column(db.String(20), nullable=False, default="terjadwal")

    klass = db.relationship("Class", back_populates="meetings")
    attendance = db.relationship("Attendance", back_populates="meeting", passive_deletes="all")
    assignments = db.relationship("Assignment", back_populates="meeting", order_by="Assignment.id", passive_deletes="all")


class Attendance(Timestamps, db.Model):
    __tablename__ = "attendance"
    __table_args__ = (
        db.UniqueConstraint("meeting_id", "enrollment_id"),
        one_of("status", ATTENDANCE_STATUS, "status"),
    )
    id = db.Column(db.Integer, primary_key=True)
    meeting_id = fk("meetings.id")
    enrollment_id = fk("enrollments.id", index=True)
    status = db.Column(db.String(10), nullable=False)
    note = db.Column(db.String(160))
    arrived_at = db.Column(db.Time)
    recorded_by = fk("users.id", nullable=True, ondelete="SET NULL")

    meeting = db.relationship("Meeting", back_populates="attendance")
    enrollment = db.relationship("Enrollment", back_populates="attendance")


class GradeComponent(Timestamps, db.Model):
    """Komponen penilaian yang ditentukan dosen untuk satu kelas. Total bobot satu kelas 100%."""
    __tablename__ = "grade_components"
    __table_args__ = (
        db.UniqueConstraint("class_id", "name"),
        one_of("kind", COMPONENT_KINDS, "kind"),
        db.CheckConstraint("weight > 0 AND weight <= 100", name="weight"),
    )
    id = db.Column(db.Integer, primary_key=True)
    class_id = fk("classes.id", ondelete="CASCADE")
    name = db.Column(db.String(60), nullable=False)
    kind = db.Column(db.String(10), nullable=False)
    weight = db.Column(db.Numeric(5, 2), nullable=False)
    position = db.Column(db.SmallInteger, nullable=False, default=0)

    klass = db.relationship("Class", back_populates="components")
    assignments = db.relationship("Assignment", back_populates="component", order_by="Assignment.id", passive_deletes="all")


class ComponentScore(Timestamps, db.Model):
    """Nilai satu peserta untuk satu komponen. Baris tidak ada berarti belum dinilai, bukan nol."""
    __tablename__ = "component_scores"
    __table_args__ = (
        db.UniqueConstraint("component_id", "enrollment_id"),
        db.CheckConstraint("score BETWEEN 0 AND 100", name="score"),
    )
    id = db.Column(db.Integer, primary_key=True)
    component_id = fk("grade_components.id")
    enrollment_id = fk("enrollments.id", index=True)
    score = db.Column(db.Numeric(5, 2), nullable=False)
    updated_by = fk("users.id", nullable=True, ondelete="SET NULL")

    component = db.relationship("GradeComponent")
    enrollment = db.relationship("Enrollment", back_populates="scores")


class Assignment(Timestamps, db.Model):
    """Tugas pada satu pertemuan. weight adalah poin persen langsung terhadap nilai akhir."""
    __tablename__ = "assignments"
    __table_args__ = (
        one_of("kind", ASSIGNMENT_KINDS, "kind"),
        one_of("status", ASSIGNMENT_STATUS, "status"),
        db.CheckConstraint("weight BETWEEN 0 AND 100", name="weight"),
        db.CheckConstraint("(component_id IS NULL AND weight = 0) OR (component_id IS NOT NULL AND weight > 0)", name="component_weight"),
        db.Index("ix_assignments_status_due", "status", "due_at"),
    )
    id = db.Column(db.Integer, primary_key=True)
    meeting_id = fk("meetings.id", index=True)
    component_id = fk("grade_components.id", nullable=True, index=True)
    title = db.Column(db.String(160), nullable=False)
    description = db.Column(db.Text)
    kind = db.Column(db.String(12), nullable=False, default="tugas")
    weight = db.Column(db.Numeric(5, 2), nullable=False, default=0)
    due_at = db.Column(db.DateTime, nullable=False)
    allow_late = db.Column(db.Boolean, nullable=False, default=True)
    status = db.Column(db.String(10), nullable=False, default="draf")
    published_at = db.Column(db.DateTime)
    created_by = fk("users.id", nullable=True, ondelete="SET NULL")

    meeting = db.relationship("Meeting", back_populates="assignments")
    component = db.relationship("GradeComponent", back_populates="assignments")
    submissions = db.relationship("Submission", back_populates="assignment", passive_deletes="all")


class Submission(Timestamps, db.Model):
    """Pengumpulan dan penilaian satu peserta untuk satu tugas."""
    __tablename__ = "submissions"
    __table_args__ = (
        db.UniqueConstraint("assignment_id", "enrollment_id"),
        db.CheckConstraint("score IS NULL OR score BETWEEN 0 AND 100", name="score"),
    )
    id = db.Column(db.Integer, primary_key=True)
    assignment_id = fk("assignments.id")
    enrollment_id = fk("enrollments.id", index=True)
    answer = db.Column(db.Text)
    link = db.Column(db.String(500))
    file_path = db.Column(db.String(160))
    file_name = db.Column(db.String(160))
    submitted_at = db.Column(db.DateTime)
    score = db.Column(db.Numeric(5, 2))
    feedback = db.Column(db.String(1000))
    graded_by = fk("users.id", nullable=True, ondelete="SET NULL")
    graded_at = db.Column(db.DateTime)

    assignment = db.relationship("Assignment", back_populates="submissions")
    enrollment = db.relationship("Enrollment")


class Grade(Timestamps, db.Model):
    """Hasil perhitungan nilai akhir satu peserta. Rinciannya ada di component_scores."""
    __tablename__ = "grades"
    __table_args__ = (db.CheckConstraint("final_score BETWEEN 0 AND 100", name="final_score"),)
    id = db.Column(db.Integer, primary_key=True)
    enrollment_id = fk("enrollments.id", unique=True)
    final_score = db.Column(db.Numeric(5, 2))
    letter = db.Column(db.String(3), index=True)
    is_passed = db.Column(db.Boolean)
    updated_by = fk("users.id", nullable=True, ondelete="SET NULL")

    enrollment = db.relationship("Enrollment", back_populates="grade")


class GradeHistory(db.Model):
    """Riwayat perubahan nilai. Baris hanya ditambah, tidak pernah diubah."""
    __tablename__ = "grade_history"
    __table_args__ = (
        one_of("source", GRADE_SOURCES, "source"),
        db.Index("ix_grade_history_enrollment", "enrollment_id", "id"),
    )
    id = db.Column(db.Integer, primary_key=True)
    enrollment_id = fk("enrollments.id")
    item = db.Column(db.String(170), nullable=False)
    old_score = db.Column(db.Numeric(5, 2))
    new_score = db.Column(db.Numeric(5, 2))
    source = db.Column(db.String(10), nullable=False)
    changed_by = fk("users.id", nullable=True, ondelete="SET NULL")
    created_at = db.Column(db.DateTime, nullable=False, default=now)

    user = db.relationship("User")


class GradeScale(Timestamps, db.Model):
    __tablename__ = "grade_scales"
    id = db.Column(db.Integer, primary_key=True)
    letter = db.Column(db.String(3), nullable=False, unique=True)
    min_score = db.Column(db.Numeric(5, 2), nullable=False, unique=True)
    is_passing = db.Column(db.Boolean, nullable=False)
