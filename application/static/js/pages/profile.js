import { api } from '../core/api.js';
import { avatar, el, fmt } from '../core/dom.js';
import { act, button, confirmAction, facts, fail, pageHead, toast } from '../core/ui.js';
import { buildForm } from '../core/form.js';
import { alarm } from '../core/notify.js';
import { prefs, savePrefs } from '../core/prefs.js';
import { photoDialog } from '../features/photo.js';

const ROLE = { admin: 'Administrator', dosen: 'Dosen', mahasiswa: 'Mahasiswa' };
const THEMES = [['sistem', 'Ikuti perangkat', 'Berganti sesuai pengaturan perangkat Anda'], ['terang', 'Terang', 'Latar putih dan abu lembut'], ['gelap', 'Gelap', 'Latar arang, nyaman di ruang redup']];
const MOTIONS = [['aktif', 'Aktif', 'Grafik, progres, dan transisi bergerak'], ['minimal', 'Minimal', 'Hanya gerakan singkat saat halaman dibuka'], ['nonaktif', 'Nonaktif', 'Tanpa animasi sama sekali']];

export default async function profile() {
  const me = await api.get('/auth/me');
  if (me.must_change_password) return [pageHead('Ganti kata sandi'), el('div', { class: 'grid two' }, password(me))];
  return [pageHead('Profil'), el('div', { class: 'grid two' }, el('div', { class: 'stack' }, identity(me), password(me)), preferences())];
}

function identity(me) {
  const person = me.identity ?? {}, holder = el('div', {});
  const input = el('input', { type: 'file', accept: 'image/jpeg,image/png', class: 'sr-only', 'aria-label': 'Pilih foto profil', onchange: () => { if (input.files[0]) photoDialog(input.files[0], show); input.value = ''; } });
  const remove = button('Hapus foto', { slim: true, onclick: () => confirmAction('Hapus foto profil', 'Foto akan dihapus dan diganti inisial nama Anda.', 'Hapus foto', async () => { await api.remove('/profile/photo'); show(null); toast('Foto profil dihapus.'); }) });
  const change = button('', { slim: true, iconName: 'camera', onclick: () => input.click() });
  const show = (photo) => {
    const own = { name: me.full_name, photo };
    holder.replaceChildren(avatar(own, true));
    document.getElementById('own-photo').replaceWith(Object.assign(avatar(own), { id: 'own-photo' }));
    remove.hidden = !photo;
    change.lastChild.textContent = photo ? 'Ganti foto' : 'Unggah foto';
  };
  show(me.photo);
  const details = person.nim ? [['NIM', person.nim], ['Angkatan', person.entry_year], ['Program studi', person.program], ['Semester', person.semester ?? 'Belum bisa ditentukan'], ['Email', person.email]]
    : person.nidn ? [['NIDN', person.nidn], ['Program studi', person.program], ['Email', person.email]] : [['Email', me.email]];
  return el('section', { class: 'card pad identity' }, holder, el('div', { class: 'stack' }, el('div', {}, el('h2', {}, person.name ?? me.full_name), el('p', { class: 'muted' }, ROLE[me.role])), el('div', { class: 'actions' }, change, remove, input), el('p', { class: 'small muted' }, 'JPG, JPEG, atau PNG. Anda bisa memotong foto sebelum menyimpan.')),
    facts([...details, ['Nama pengguna', me.username], ['Login terakhir', fmt.time(me.last_login_at)]]));
}

function password(me) {
  const form = buildForm([{ name: 'current_password', label: 'Kata sandi saat ini', type: 'password', required: true, autocomplete: 'current-password', full: true },
    { name: 'new_password', label: 'Kata sandi baru', type: 'password', required: true, autocomplete: 'new-password', full: true, hint: 'Minimal 10 karakter, berisi huruf dan angka.' }], {}, {
    label: 'Ganti kata sandi',
    // Token CSRF ikut berganti bersama sesi, jadi halaman dimuat ulang.
    submit: async (data) => { await api.put('/auth/password', data); location.assign('/'); },
  });
  return el('section', { class: 'card pad stack' }, me.must_change_password && el('p', { class: 'notice warn' }, 'Ganti kata sandi sementara Anda untuk mulai memakai aplikasi.'), el('h2', {}, 'Ganti kata sandi'), form);
}

function preferences() {
  const choices = (name, legend, options) => el('fieldset', { class: 'choices' }, el('legend', {}, legend), options.map(([value, label, hint]) => el('label', {},
    el('input', { type: 'radio', name, value, checked: prefs[name] === value, onchange: () => savePrefs({ [name]: value }).catch(fail) }), label, el('span', {}, hint))));
  const theme = choices('theme', 'Tema', THEMES);
  addEventListener('tampilan', () => { for (const input of theme.querySelectorAll('input')) input.checked = input.value === prefs.theme; });
  const sound = el('input', { type: 'checkbox', class: 'check-input', id: 'suara', checked: prefs.sound, onchange: () => alarm.setSound(sound.checked).catch(fail) });
  const browser = el('input', { type: 'checkbox', class: 'check-input', id: 'browser', checked: prefs.browser, onchange: async () => { try { await alarm.setBrowser(browser.checked); } catch (error) { fail(error); } paint(); } });
  const status = el('p', { class: 'small muted' }), ask = button('Izinkan di browser ini', { slim: true, onclick: async (event) => { await act(event.currentTarget, () => alarm.setBrowser(true)); browser.checked = prefs.browser; paint(); } });
  const paint = () => {
    status.textContent = { granted: 'Browser ini sudah mengizinkan notifikasi.', denied: 'Browser memblokir notifikasi. Ubah izin situs ini di pengaturan browser.', unsupported: 'Browser ini tidak mendukung notifikasi.' }[alarm.permission] ?? 'Browser ini belum memberi izin.';
    ask.hidden = alarm.permission !== 'default';
  };
  paint();
  return el('section', { class: 'card pad stack', id: 'preferensi' }, el('h2', {}, 'Tampilan dan peringatan'), theme, choices('motion', 'Animasi', MOTIONS),
    matchMedia('(prefers-reduced-motion: reduce)').matches && el('p', { class: 'notice' }, 'Perangkat Anda meminta gerakan dikurangi, jadi animasi tetap dimatikan.'),
    el('div', {}, el('div', { class: 'switch-row' }, el('label', { for: 'suara' }, el('strong', {}, 'Suara peringatan'), el('div', { class: 'small muted' }, 'Nada pendek, sekali untuk setiap peringatan baru.')), sound),
      el('div', { class: 'switch-row' }, el('label', { for: 'browser' }, el('strong', {}, 'Notifikasi browser'), el('div', { class: 'small muted' }, 'Muncul saat tab SAAS sedang tidak dibuka.')), browser)),
    el('div', { class: 'actions' }, status, ask), el('p', { class: 'small muted' }, 'Suara dan notifikasi bekerja selama halaman SAAS terbuka. Browser mengizinkan suara setelah Anda mengeklik halaman satu kali.'));
}
