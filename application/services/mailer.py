import smtplib
import ssl
from email.message import EmailMessage

from flask import current_app


class MailError(Exception):
    pass


def is_configured():
    return bool(current_app.config["SMTP_HOST"] and current_app.config["MAIL_FROM"])


def _connect():
    config = current_app.config
    server = smtplib.SMTP(config["SMTP_HOST"], config["SMTP_PORT"], timeout=15)
    try:
        if config["SMTP_USE_TLS"]:
            server.starttls(context=ssl.create_default_context())
        if config["SMTP_USER"]:
            server.login(config["SMTP_USER"], config["SMTP_PASSWORD"])
    except Exception:
        server.close()
        raise
    return server


def send(recipient, subject, body):
    message = EmailMessage()
    message["From"], message["To"] = current_app.config["MAIL_FROM"], recipient
    message["Subject"] = " ".join(subject.split())
    message.set_content(body)
    try:
        with _connect() as server:
            server.send_message(message)
    except (OSError, smtplib.SMTPException) as error:
        raise MailError(f"{type(error).__name__}: {error}"[:255]) from error


def check():
    try:
        with _connect() as server:
            server.noop()
    except (OSError, smtplib.SMTPException) as error:
        raise MailError(f"{type(error).__name__}: {error}"[:255]) from error
