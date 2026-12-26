from flask_wtf import FlaskForm
from wtforms import PasswordField, StringField
from wtforms.validators import DataRequired, Length


class LoginForm(FlaskForm):
    username = StringField("Nama pengguna", validators=[DataRequired("Isi nama pengguna."), Length(max=50)],
                           render_kw={"autocomplete": "username", "autofocus": True})
    password = PasswordField("Kata sandi", validators=[DataRequired("Isi kata sandi."), Length(max=200)],
                             render_kw={"autocomplete": "current-password"})
