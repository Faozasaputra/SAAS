// Mahasiswa: progres sendiri, tugas terdekat, dan kondisi setiap mata kuliah.
import { el, fmt } from '../core/dom.js';
import { motion } from '../core/prefs.js';
import { badge, passBadge, state, ZONES } from '../core/ui.js';
import { agenda, alertCard, card, columns, greeting, more, totals } from './shared.js';

const SVG = 'http://www.w3.org/2000/svg';

export default function student(data) {
  const { counts, grades, assignments, schedule } = data;
  return [hero(data),
    totals([[fmt.number(grades.average === null ? null : Math.round(grades.average * 10) / 10), 'Rata-rata nilai', '/nilai'], [counts.courses, 'Mata kuliah', '/kelas'], [counts.open, 'Tugas belum dikerjakan', '/tugas', counts.open > 0],
      [counts.submitted, 'Tugas sudah dikumpulkan', '/tugas?selesai=1'], [data.alerts.counts.critical + data.alerts.counts.warning, 'Peringatan akademik', '/alert', data.alerts.counts.critical + data.alerts.counts.warning > 0]]),
    courses(data),
    columns([card('Tugas terdekat', more('/tugas', 'Semua tugas'), assignments.length ? el('ul', { class: 'feed' }, assignments.map((row) => el('li', {}, el('div', { class: 'grow' }, el('a', { href: `/tugas/${row.id}` }, row.title), el('div', { class: 'small muted' }, row.class_label)), due(row))))
      : state('Tidak ada tugas yang menunggu', 'Tugas baru dari dosen akan muncul di sini.')), alertCard(data, 'Peringatan akademik')],
    [card('Jadwal perkuliahan', null, agenda(schedule, ['Tidak ada pertemuan terjadwal']))])];
}

/* Sisa waktu dalam kata-kata yang langsung dimengerti. */
export function due(row) {
  const hours = (new Date(row.due_at) - Date.now()) / 36e5;
  if (hours < 0) return badge('failed', 'Terlambat');
  if (hours < 24) return badge('warning', hours < 1 ? 'Kurang dari 1 jam' : `${Math.floor(hours)} jam lagi`);
  return badge('information', `${Math.floor(hours / 24)} hari lagi`);
}

function hero({ semester, attendance, counts, schedule, threshold }) {
  const [next] = schedule, risky = attendance.at_risk;
  const low = attendance.average !== null && attendance.average < threshold;
  return el('section', { class: 'hero student' },
    el('div', {}, el('h1', {}, greeting()), el('p', {}, semester ?? 'Belum ada semester aktif'),
      el('p', {}, risky ? `Kehadiran Anda di bawah batas pada ${risky} mata kuliah. Periksa rinciannya di bawah.` : attendance.average === null ? 'Kehadiran muncul setelah pertemuan pertama.' : 'Kehadiran Anda memenuhi batas di semua mata kuliah.'),
      next && el('div', { class: 'next' }, el('p', {}, `Pertemuan berikutnya, ${fmt.day(next.date)}`), el('strong', {}, `${next.class_label}, pertemuan ${next.number}`), el('p', {}, [next.schedule, next.room].filter(Boolean).join(', ')))),
    el('div', { class: 'rings' }, ring(attendance.average, fmt.percent(attendance.average), 'Rata-rata kehadiran', '/presensi', `batas ${fmt.percent(threshold)}`, low ? 'kurang' : null),
      ring(counts.assignments ? counts.submitted / counts.assignments * 100 : null, counts.assignments ? `${counts.submitted}/${counts.assignments}` : '-', 'Tugas dikumpulkan', '/tugas', `${counts.open} belum dikerjakan`)));
}

function ring(value, label, caption, href, detail, zone) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 120 120');
  svg.setAttribute('aria-hidden', 'true');
  const circle = (className, offset) => {
    const node = document.createElementNS(SVG, 'circle');
    for (const [key, content] of Object.entries({ cx: 60, cy: 60, r: 50, class: className, pathLength: 100 })) node.setAttribute(key, content);
    if (offset !== undefined) node.style.strokeDashoffset = offset;
    svg.append(node);
  };
  circle('track');
  if (value) circle('value', 100 - Math.min(value, 100));
  const text = document.createElementNS(SVG, 'text');
  text.setAttribute('x', 60);
  text.setAttribute('y', 68);
  text.textContent = label;
  svg.append(text);
  if (value && motion() === 'aktif' && label.endsWith('%')) count(text, value);
  return el('a', { class: 'ring', href, 'data-zone': zone, 'aria-label': `${caption} ${label}, ${detail}` }, svg, el('span', {}, caption, el('small', {}, detail)));
}

function count(node, value) {
  const started = performance.now(), final = node.textContent;
  const step = (time) => {
    const share = Math.min(1, (time - started) / 900);
    node.textContent = share < 1 ? fmt.percent(value * (1 - (1 - share) ** 3)) : final;
    if (share < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function courses({ courses: rows, threshold }) {
  const attendance = (row) => el('div', {}, el('div', { class: 'line' }, el('span', { class: 'muted' }, row.held ? `Hadir ${row.present} dari ${row.held}` : 'Belum ada pertemuan'), row.held > 0 && el('span', { class: 'zone num', 'data-zone': row.zone }, fmt.percent(row.percent), el('span', { class: 'sr-only' }, `, ${ZONES[row.zone]}`))),
    el('span', { class: 'bar', 'data-zone': row.zone }, row.held > 0 && el('i', { 'width%': row.percent }), el('b', { 'left%': threshold, title: `Batas ${threshold}%` })));
  const grade = (row) => (row.final_score !== null ? el('div', { class: 'line' }, el('span', {}, el('strong', { class: 'num' }, fmt.number(row.final_score)), ` (${row.letter})`), passBadge(row))
    : el('div', {}, el('div', { class: 'line' }, el('span', { class: 'muted' }, row.missing.length ? `Menunggu ${row.missing.join(', ')}` : 'Belum ada nilai'), el('span', { class: 'num' }, `${fmt.number(row.assessed)}%`)),
      el('span', { class: 'bar', 'data-zone': 'nilai', title: 'Bobot yang sudah dinilai' }, el('i', { 'width%': row.assessed }))));
  return el('section', { class: 'card courses-card' }, el('header', { class: 'toolbar' }, el('h2', {}, 'Mata kuliah saya'), el('span', { class: 'small muted' }, `Garis tegak menandai batas kehadiran ${fmt.percent(threshold)}`)),
    rows.length ? el('ul', { class: 'courses' }, rows.map((row) => el('li', {}, el('div', {}, el('a', { href: `/kelas/${row.id}#nilai` }, row.label), el('div', { class: 'small muted' }, [row.lecturer, row.schedule, row.room].filter(Boolean).join(', '))), attendance(row), grade(row))))
      : state('Anda belum terdaftar di kelas mana pun', 'Hubungi bagian akademik bila ini tidak sesuai.'));
}
