class AppError(Exception):
    """Kesalahan yang aman ditampilkan kepada pengguna."""
    status = 400
    code = "bad_request"

    def __init__(self, message, fields=None):
        super().__init__(message)
        self.message = message
        self.fields = fields or {}


class ValidationError(AppError):
    status = 422
    code = "validation_error"

    def __init__(self, fields=None, message="Periksa kembali isian yang ditandai."):
        super().__init__(message, fields)


class NotFound(AppError):
    status = 404
    code = "not_found"

    def __init__(self, message="Data tidak ditemukan."):
        super().__init__(message)


class Forbidden(AppError):
    status = 403
    code = "forbidden"

    def __init__(self, message="Peran Anda tidak memiliki izin untuk tindakan ini."):
        super().__init__(message)


class Conflict(AppError):
    status = 409
    code = "conflict"
