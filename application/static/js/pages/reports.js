import { api, download, query } from '../core/api.js';
import { el, isAdmin } from '../core/dom.js';
import { act, button, pageHead } from '../core/ui.js';

const REPORTS = [
  ['nilai', 'Laporan nilai', 'Nilai setiap komponen, nilai akhir, huruf, status lulus atau gagal, dan ringkasan kelas.', true, true], ['presensi', 'Laporan presensi', 'Jumlah hadir, izin, sakit, alpa, persentase kehadiran, dan status terhadap batas.', true, true],
  ['mahasiswa', 'Laporan mahasiswa', 'Seluruh data mahasiswa.'], ['dosen', 'Laporan dosen', 'Data dosen dan jumlah kelas semester aktif.'],
  ['alert', 'Laporan alert', 'Riwayat alert, prioritas, dan waktu selesai.'], ['otomatisasi', 'Laporan otomatisasi', 'Riwayat eksekusi job oleh worker.']];

export default async function reports() {
  const [classes, daily] = await Promise.all([api.get('/classes?active=true&per_page=100'), isAdmin ? api.get('/reports/daily') : []]);
  const items = REPORTS.filter(([, , , staff]) => isAdmin || staff).map(([kind, title, text, , byClass]) => {
    const pick = byClass && el('select', { class: 'input', 'aria-label': `Kelas untuk ${title.toLowerCase()}` }, el('option', { value: '' }, 'Semua kelas semester aktif'), classes.map((item) => el('option', { value: String(item.id) }, item.label)));
    const get = (format, label) => button(label, { iconName: 'download', slim: true, 'aria-label': `${title} ${label}`, onclick: (event) => act(event.currentTarget, () => download(`/reports/${kind}${query({ format, class_id: pick?.value })}`), `${title} diunduh.`) });
    return el('li', {}, el('div', {}, el('h2', {}, title), el('p', {}, text)), el('div', { class: 'actions' }, pick, get('pdf', 'PDF'), get('xlsx', 'Excel')));
  });
  return [pageHead('Laporan', 'Setiap unduhan tercatat di log aktivitas.'), el('div', { class: 'stack' }, el('ul', { class: 'card reports' }, items),
    isAdmin && el('section', { class: 'card pad' }, el('header', {}, el('h2', {}, 'Laporan harian')), daily.length
      ? el('ul', { class: 'feed' }, daily.map((file) => el('li', {}, el('div', { class: 'grow' }, file.name), button('Unduh', { slim: true, 'aria-label': `Unduh ${file.name}`, onclick: (event) => act(event.currentTarget, () => download(`/reports/daily/${file.name}`)) }))))
      : el('p', { class: 'muted' }, 'Belum ada. Worker membuat laporan sesuai jadwal di halaman Otomatisasi.')))];
}
