import { api } from '../core/api.js';
import { el } from '../core/dom.js';
import { act, button, fail, pageHead, toast } from '../core/ui.js';
import { control } from '../core/form.js';

const GROUPS = { aplikasi: ['Aplikasi', 'Nama ini tampil di menu dan laporan.'], nilai: ['Komposisi bawaan', 'Dipakai saat kelas baru dibuat. Total harus 100%. Dosen mengatur komposisi kelasnya sendiri di tab Nilai.'], presensi: ['Presensi', 'Dipakai untuk rekap dan peringatan.'],
  notifikasi: ['Notifikasi', 'Alamat server email diatur di berkas .env.'], sistem: ['Sistem', 'Jadwal job diatur di halaman Otomatisasi.'] };

export default async function settings() {
  const { items, scales } = await api.get('/settings');
  const controls = items.map((item) => ({ item, ...control({ name: item.key, label: item.label, type: item.type === 'bool' ? 'checkbox' : item.type === 'choice' ? 'select' : 'text', required: true, options: item.options.map((option) => [option, option[0].toUpperCase() + option.slice(1)]) }, item.type === 'bool' ? item.value === 'true' : item.value) }));
  const save = button('Simpan pengaturan', { kind: 'primary', onclick: async () => {
    save.disabled = true;
    try {
      const values = controls.map(({ item, read }) => ({ key: item.key, value: item.type === 'bool' ? String(read()) : read() }));
      const result = await api.put('/settings', { items: values });
      controls.forEach(({ show }) => show());
      toast(result.changed.length ? 'Pengaturan disimpan.' : 'Tidak ada perubahan.');
    } catch (error) {
      controls.forEach(({ item, show }) => show(error.fields?.[item.key]));
      controls.find(({ item }) => error.fields?.[item.key])?.input.focus();
      fail(error);
    } finally { save.disabled = false; }
  } });
  const groups = Object.entries(GROUPS).map(([key, [title, text]]) => el('div', { class: 'settings-group' }, el('div', {}, el('h2', {}, title), el('p', { class: 'small muted' }, text)), el('div', { class: 'fields' }, controls.filter(({ item }) => item.group === key).map(({ wrapper }) => wrapper))));
  return [pageHead('Pengaturan'), el('div', { class: 'stack' }, el('section', { class: 'card' }, groups, el('div', { class: 'save-bar' }, el('span', { class: 'small muted' }, 'Perubahan berlaku setelah disimpan.'), save)), scaleCard(scales))];
}

function scaleCard(scales) {
  const rows = el('div', { class: 'stack' });
  const add = (scale = { letter: '', min_score: 0, is_passing: false }) => {
    const parts = [control({ name: 'letter', label: 'Huruf', maxlength: 3 }, scale.letter), control({ name: 'min_score', label: 'Nilai minimal' }, String(scale.min_score)), control({ name: 'is_passing', label: 'Lulus', type: 'checkbox' }, scale.is_passing)];
    const row = el('div', { class: 'scale-row' }, parts.map((part) => part.wrapper), button('Hapus', { kind: 'quiet', slim: true, 'aria-label': `Hapus kategori ${scale.letter}`, onclick: () => row.remove() }));
    row.read = () => Object.fromEntries(parts.map((part) => [part.field.name, part.read()]));
    rows.append(row);
  };
  scales.forEach(add);
  const save = button('Simpan kategori', { kind: 'primary', onclick: () => act(save, () => api.put('/settings/grade-scales', { items: [...rows.children].map((row) => row.read()) }), (result) => `Kategori disimpan. ${result.recalculated} nilai disesuaikan.`) });
  return el('section', { class: 'card settings-group' }, el('div', {}, el('h2', {}, 'Kategori nilai huruf'), el('p', { class: 'small muted' }, 'Nilai awal hanya contoh, bukan aturan resmi kampus. Sesuaikan dengan pedoman akademik Anda.')),
    el('div', { class: 'stack' }, rows, el('div', { class: 'actions' }, button('Tambah kategori', { iconName: 'plus', onclick: () => add() }), save)));
}
