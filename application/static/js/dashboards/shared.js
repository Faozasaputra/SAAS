import { lineChart } from '../core/charts.js';
import { el, fmt, user } from '../core/dom.js';
import { badge, state } from '../core/ui.js';

export const greeting = () => `Halo, ${user.name.split(' ')[0]}`;
export const card = (title, link, ...content) => el('section', { class: 'card pad' }, el('header', {}, el('h2', {}, title), link), content);
export const more = (href, label) => el('a', { href, class: 'small' }, label);

/* cells: [nilai, label, tautan, perlu perhatian] */
export const totals = (cells) => el('section', { class: 'card totals', 'aria-label': 'Ringkasan jumlah' },
  cells.map(([value, label, href, attention]) => el(href ? 'a' : 'div', { href, class: attention ? 'attention' : undefined }, el('strong', { class: 'num' }, value), el('span', {}, label))));

/* Dua kolom bertumpuk supaya kartu dengan tinggi berbeda tidak meninggalkan ruang kosong. */
export const columns = (left, right) => el('div', { class: 'columns' }, el('div', {}, left), el('div', {}, right));

export function alertCard({ alerts: { counts, latest } }, title = 'Alert terbuka') {
  return card(title, more('/alert', 'Buka semua alert'),
    el('p', { class: 'actions counts' }, badge('critical', `${counts.critical} kritis`), badge('warning', `${counts.warning} peringatan`), badge('information', `${counts.information} informasi`)),
    latest.length ? el('ul', { class: 'feed' }, latest.map((item) => el('li', {}, el('div', { class: 'grow' }, el('a', { href: `/alert?id=${item.id}` }, item.title), el('div', { class: 'small muted' }, fmt.time(item.at))), badge(item.priority))))
      : state('Tidak ada alert terbuka', 'Sistem akan memberi tahu bila ada kondisi yang perlu ditangani.'));
}

export function trendCard({ attendance: { trend }, threshold }) {
  return card('Kehadiran per pertemuan', null, trend.length ? lineChart(trend.map((row) => `P${row.meeting}`), trend.map((row) => row.percent), threshold)
    : state('Belum ada presensi', 'Grafik muncul setelah presensi pertama disimpan.'));
}

export function agenda(rows, empty) {
  if (!rows.length) return state(...empty);
  return el('ul', { class: 'agenda' }, rows.map((row) => {
    const date = new Date(`${row.date}T00:00`);
    return el('li', {}, el('time', { datetime: row.date }, date.toLocaleDateString('id-ID', { weekday: 'short' }), el('strong', { class: 'num' }, date.getDate()), date.toLocaleDateString('id-ID', { month: 'short' })),
      el('div', {}, el('a', { href: `/kelas/${row.class_id}#pertemuan` }, row.class_label), el('div', { class: 'small muted' }, [`Pertemuan ${row.number}`, row.topic, row.schedule, row.room].filter(Boolean).join(', '))));
  }));
}
