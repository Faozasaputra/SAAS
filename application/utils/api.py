"""Pembungkus endpoint REST: autentikasi, izin, validasi, transaksi, dan format respons."""
from functools import wraps

from flask import Response, jsonify, request
from flask_login import current_user

from ..extensions import db
from ..permissions import can
from .errors import AppError, Forbidden, ValidationError
from .validation import Int, Str, validate

PAGE_QUERY = {"page": Int(min=1, default=1), "per_page": Int(min=1, max=100, default=20), "sort": Str(max=40), "q": Str(max=80)}


class Unauthorized(AppError):
    status = 401
    code = "unauthorized"


def endpoint(summary, permission=None, body=None, query=None, status=200, public=False):
    """Fungsi yang dibungkus menerima `data` (isi JSON) dan `args` (query string) bila skemanya ada."""
    def decorate(view):
        @wraps(view)
        def wrapper(**kwargs):
            if not public:
                if not current_user.is_authenticated:
                    raise Unauthorized("Sesi Anda sudah berakhir. Masuk kembali.")
                if permission and current_user.must_change_password:
                    raise Forbidden("Ganti kata sandi sementara Anda terlebih dahulu.")
                if permission and not can(current_user, permission):
                    raise Forbidden()
            if body is not None:
                payload = request.get_json(silent=True)
                if payload is None:
                    raise ValidationError(message="Kirim isi permintaan dalam format JSON.")
                kwargs["data"] = validate(body, payload)
            if query is not None:
                kwargs["args"] = validate(query, request.args.to_dict())
            result = view(**kwargs)
            db.session.commit()
            if isinstance(result, Response):
                return result
            data, meta = result if isinstance(result, tuple) else (result, None)
            payload = {"data": data}
            if meta is not None:
                payload["meta"] = meta
            return jsonify(payload), status
        wrapper.api = {"summary": summary, "permission": permission, "body": body, "query": query, "status": status, "public": public}
        return wrapper
    return decorate


def paginate(query, args, serialize, sorts, default):
    """sorts: nama yang boleh dipakai pada ?sort=. Awalan minus berarti menurun."""
    name = args.get("sort") or default
    column = sorts.get(name.lstrip("-"))
    if column is None:
        raise ValidationError({"sort": "Pilihan: " + ", ".join(sorts)})
    order = column.desc() if name.startswith("-") else column.asc()
    primary = query.column_descriptions[0]["entity"].id
    page = db.paginate(query.order_by(order, primary), page=args["page"], per_page=args["per_page"], error_out=False)
    return [serialize(item) for item in page.items], {"page": page.page, "per_page": page.per_page, "total": page.total, "pages": page.pages}


def download(content, filename, mimetype):
    response = Response(content, mimetype=mimetype)
    response.headers.set("Content-Disposition", "attachment", filename=filename)
    return response


MIME = {"pdf": "application/pdf", "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}
