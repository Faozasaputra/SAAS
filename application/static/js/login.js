import { icon } from './core/dom.js';
import { startPrefs } from './core/prefs.js';
import { startCampus } from './scenes/campus.js';

startPrefs();
startCampus(document.getElementById('campus'));

const form = document.getElementById('login-form'), message = document.getElementById('login-message');
const password = form.elements.password, reveal = document.getElementById('reveal'), submit = form.querySelector('[type=submit]');

reveal.hidden = false;
reveal.addEventListener('click', () => {
  const shown = password.type === 'password';
  password.type = shown ? 'text' : 'password';
  reveal.replaceChildren(icon(shown ? 'eye-off' : 'eye'));
  reveal.setAttribute('aria-pressed', String(shown));
  reveal.setAttribute('aria-label', shown ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
  password.focus();
});

function report(text, kind = 'bad') {
  message.hidden = !text;
  message.className = `notice ${kind}`;
  message.textContent = text ?? '';
}
function mark(name, text) {
  const error = document.getElementById(`${name}-error`);
  error.hidden = !text;
  error.textContent = text ?? '';
  form.elements[name].setAttribute('aria-invalid', String(Boolean(text)));
}
for (const name of ['username', 'password']) form.elements[name].addEventListener('input', () => mark(name));

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  report();
  const empty = [['username', 'Isi nama pengguna.'], ['password', 'Isi kata sandi.']].filter(([name]) => !form.elements[name].value.trim());
  empty.forEach(([name, text]) => mark(name, text));
  if (empty.length) { form.elements[empty[0][0]].focus(); return; }
  submit.disabled = true;
  submit.setAttribute('aria-busy', 'true');
  submit.textContent = 'Memeriksa akun';
  try {
    const response = await fetch(location.href, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } });
    const payload = await response.json();
    if (!response.ok) throw Object.assign(new Error(payload.error.message), { fields: payload.error.fields });
    submit.textContent = 'Berhasil masuk';
    report(`Selamat datang, ${payload.data.name}. Dashboard sedang dibuka.`, 'good');
    try { sessionStorage.setItem('saas-masuk', '1'); } catch { /* Sambutan di dashboard dilewati. */ }
    location.assign(payload.data.redirect);
  } catch (error) {
    report(error instanceof SyntaxError || error instanceof TypeError ? 'Server tidak bisa dihubungi. Periksa koneksi Anda lalu coba lagi.' : error.message);
    Object.entries(error.fields ?? {}).forEach(([name, text]) => form.elements[name] && mark(name, text));
    form.classList.remove('shake');
    void form.offsetWidth;
    form.classList.add('shake');
    submit.disabled = false;
    submit.removeAttribute('aria-busy');
    submit.textContent = 'Masuk';
    password.select();
  }
});
