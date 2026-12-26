// Dosen: pertemuan berikutnya, pekerjaan yang menunggu, lalu kondisi kelas. Tidak ada gerakan latar.
import { rankChart } from '../core/charts.js';
import { el, fmt, icon } from '../core/dom.js';
import { state } from '../core/ui.js';
import { agenda, alertCard, card, columns, greeting, more, totals, trendCard } from './shared.js';

const QUICK = [['calendar', 'Kelola pertemuan', '/kelas?buka=pertemuan'], ['task', 'Buat tugas', '/tugas?buat=1'], ['score', 'Input nilai', '/kelas?buka=nilai'],
  ['check', 'Kelola presensi', '/presensi'], ['users', 'Lihat daftar mahasiswa', '/mahasiswa'], ['file', 'Lihat laporan kelas', '/laporan']];

export default function lecturer(data) {
  const { counts, attendance, grades, threshold } = data;
  return [hero(data),
    el('nav', { class: 'card quick', 'aria-label': 'Akses cepat' }, QUICK.map(([name, label, href]) => el('a', { href }, icon(name), label))),
    totals([[counts.courses, 'Mata kuliah diampu', '/mata-kuliah'], [counts.classes, 'Kelas aktif', '/kelas'], [counts.students, 'Mahasiswa', '/mahasiswa'],
      [counts.review, 'Tugas perlu diperiksa', '/tugas?periksa=1', counts.review > 0], [counts.unfinished, 'Pertemuan belum diselesaikan', '/presensi', counts.unfinished > 0]]),
    columns([work(data),
      card('Rata-rata kehadiran per kelas', null, attendance.classes.some((row) => row.held) ? rankChart(attendance.classes.filter((row) => row.held).map((row) => ({ id: row.id, label: row.label, value: row.percent, zone: row.zone })), 'Kehadiran', { unit: '%', limit: threshold, zoneOf: (row) => row.zone })
        : state('Belum ada presensi', 'Grafik muncul setelah presensi pertama disimpan.')),
      card('Rata-rata nilai per kelas', null, grades.classes.length ? rankChart(grades.classes.map((row) => ({ id: row.id, label: row.label, value: row.average })), 'Rata-rata nilai akhir')
        : state('Belum ada nilai akhir', 'Nilai akhir muncul setelah semua komponen lengkap.')),
      trendCard(data)],
    [card('Jadwal pertemuan', null, agenda(data.schedule, ['Tidak ada pertemuan terjadwal', 'Tambahkan pertemuan dari halaman kelas.'])), alertCard(data)])];
}

function hero({ semester, attendance, grades, schedule }) {
  const [next] = schedule;
  return el('section', { class: 'hero lecturer' },
    el('div', {}, el('h1', {}, greeting()), el('p', {}, semester ?? 'Belum ada semester aktif'),
      next ? el('div', { class: 'next' }, el('p', {}, `Pertemuan berikutnya, ${fmt.day(next.date)}`), el('strong', {}, `${next.class_label}, pertemuan ${next.number}`),
        el('p', {}, [next.topic, next.schedule, next.room].filter(Boolean).join(', ')), el('a', { class: 'btn', href: `/kelas/${next.class_id}#pertemuan` }, 'Buka pertemuan'))
        : el('p', { class: 'next' }, 'Tidak ada pertemuan terjadwal.')),
    el('div', { class: 'pair' }, el('div', {}, el('strong', { class: 'figure num' }, fmt.percent(attendance.average)), el('p', {}, 'rata-rata kehadiran mahasiswa')),
      el('div', {}, el('strong', { class: 'figure num' }, fmt.number(grades.average === null ? null : Math.round(grades.average * 10) / 10)), el('p', {}, 'rata-rata nilai akhir'))));
}

function work({ review, unfinished }) {
  const items = [...review.map((row) => el('li', {}, icon('task'), el('div', { class: 'grow' }, el('a', { href: `/tugas/${row.id}` }, `Periksa ${row.waiting} pengumpulan: ${row.title}`), el('div', { class: 'small muted' }, `${row.class_label}, batas waktu ${fmt.time(row.due_at)}`)))),
    ...unfinished.map((row) => el('li', {}, icon('check'), el('div', { class: 'grow' }, el('a', { href: `/presensi?kelas=${row.class_id}&pertemuan=${row.id}` }, `Isi presensi ${row.class_label}, pertemuan ${row.number}`), el('div', { class: 'small muted' }, `${fmt.date(row.date)}${row.topic ? `, ${row.topic}` : ''}`))))];
  return card('Perlu Anda tangani', more('/tugas', 'Semua tugas'), items.length ? el('ul', { class: 'feed' }, items) : state('Semua pekerjaan selesai', 'Pengumpulan sudah dinilai dan presensi sudah diisi.'));
}
