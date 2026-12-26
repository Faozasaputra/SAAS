"""Validasi input JSON di sisi server. Dipakai semua endpoint."""
import re
from datetime import date, datetime, time
from decimal import Decimal, InvalidOperation

from .errors import ValidationError

EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class Field:
    type_name = "string"

    def __init__(self, required=False, default=None):
        self.required = required
        self.default = default

    def parse(self, value):
        raise NotImplementedError

    def describe(self):
        return self.type_name + (", wajib" if self.required else ", opsional")


class Str(Field):
    def __init__(self, required=False, max=255, min=0, pattern=None, message=None, email=False, default=None):
        super().__init__(required, default)
        self.max, self.min, self.email = max, min, email
        self.pattern = re.compile(pattern) if pattern else None
        self.message = message
        self.type_name = "email" if email else f"string maks {max}"

    def parse(self, value):
        if not isinstance(value, (str, int)) or isinstance(value, bool):
            raise ValueError("Isi dengan teks.")
        value = str(value).strip()
        if len(value) > self.max:
            raise ValueError(f"Maksimal {self.max} karakter.")
        if len(value) < self.min:
            raise ValueError(f"Minimal {self.min} karakter.")
        if self.email and not EMAIL.match(value):
            raise ValueError("Format email tidak valid.")
        if self.pattern and not self.pattern.fullmatch(value):
            raise ValueError(self.message or "Format tidak valid.")
        return value


class Int(Field):
    def __init__(self, required=False, min=None, max=None, default=None):
        super().__init__(required, default)
        self.min, self.max = min, max
        span = "" if min is None and max is None else f" {min if min is not None else ''}..{max if max is not None else ''}"
        self.type_name = "integer" + span

    def parse(self, value):
        if isinstance(value, (bool, float)):
            raise ValueError("Isi dengan bilangan bulat.")
        try:
            value = int(value)
        except (TypeError, ValueError):
            raise ValueError("Isi dengan bilangan bulat.") from None
        _range(value, self.min, self.max)
        return value


class Dec(Field):
    def __init__(self, required=False, min=None, max=None, default=None):
        super().__init__(required, default)
        self.min, self.max = min, max
        self.type_name = f"decimal {min}..{max}"

    def parse(self, value):
        try:
            value = Decimal(str(value).replace(",", "."))
            if not value.is_finite():
                raise InvalidOperation
        except InvalidOperation:
            raise ValueError("Isi dengan angka.") from None
        _range(value, self.min, self.max)
        return value.quantize(Decimal("0.01"))


class Bool(Field):
    type_name = "boolean"

    def parse(self, value):
        if value in (True, "true", "1"):
            return True
        if value in (False, "false", "0"):
            return False
        raise ValueError("Isi dengan ya atau tidak.")


class Date(Field):
    type_name = "date YYYY-MM-DD"

    def parse(self, value):
        try:
            return date.fromisoformat(value)
        except (TypeError, ValueError):
            raise ValueError("Format tanggal harus YYYY-MM-DD.") from None


class Moment(Field):
    type_name = "datetime YYYY-MM-DDTHH:MM"

    def parse(self, value):
        try:
            moment = datetime.fromisoformat(value)
        except (TypeError, ValueError):
            raise ValueError("Isi tanggal dan jam.") from None
        if moment.tzinfo:
            raise ValueError("Tulis waktu Jakarta tanpa zona waktu.")
        return moment.replace(second=0, microsecond=0)


class Clock(Field):
    type_name = "time HH:MM"

    def parse(self, value):
        try:
            return time.fromisoformat(value).replace(second=0, microsecond=0)
        except (TypeError, ValueError):
            raise ValueError("Format waktu harus JJ:MM.") from None


class Choice(Field):
    def __init__(self, options, required=False, default=None):
        super().__init__(required, default)
        self.options = tuple(options)
        self.type_name = " | ".join(self.options)

    def parse(self, value):
        if value not in self.options:
            raise ValueError("Pilih salah satu opsi yang tersedia.")
        return value


class ListOf(Field):
    def __init__(self, schema, required=True, max=500):
        super().__init__(required)
        self.schema, self.max = schema, max
        self.type_name = "array of {" + ", ".join(f"{k}: {v.describe()}" for k, v in schema.items()) + "}"

    def parse(self, value):
        if not isinstance(value, list):
            raise ValueError("Isi dengan daftar.")
        if len(value) > self.max:
            raise ValueError(f"Maksimal {self.max} baris per permintaan.")
        rows = []
        for index, item in enumerate(value):
            try:
                rows.append(validate(self.schema, item))
            except ValidationError as error:
                name, text = next(iter(error.fields.items()), ("", error.message))
                raise ValueError(f"Baris {index + 1}, {name}: {text}") from None
        return rows


def _range(value, low, high):
    if low is not None and value < low:
        raise ValueError(f"Nilai minimal {low}.")
    if high is not None and value > high:
        raise ValueError(f"Nilai maksimal {high}.")


def validate(schema, payload, partial=False):
    """Mengembalikan data bersih. Kunci di luar skema diabaikan."""
    if not isinstance(payload, dict):
        raise ValidationError(message="Isi permintaan harus berupa objek JSON.")
    clean, errors = {}, {}
    for name, field in schema.items():
        value = payload.get(name)
        if isinstance(value, str) and not value.strip():
            value = None
        if value is None:
            if partial and name not in payload:
                continue
            if field.required:
                errors[name] = "Wajib diisi."
            else:
                clean[name] = field.default
            continue
        try:
            clean[name] = field.parse(value)
        except ValueError as error:
            errors[name] = str(error)
    if errors:
        raise ValidationError(errors)
    return clean
