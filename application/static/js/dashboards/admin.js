// Administrator: kendali sistem. Kehadiran semua kelas tampil sebagai balok kaca 3D.
import { columnChart, rankChart } from '../core/charts.js';
import { el, fmt } from '../core/dom.js';
import { motion, savePrefs } from '../core/prefs.js';
import { badge, state } from '../core/ui.js';
import { whenVisible } from '../scenes/stage.js';
import { alertCard, card, columns, greeting, more, totals, trendCard } from './shared.js';

export default function admin(data) {
  const { counts, email, grades, alerts } = data;
  const open = alerts.counts.critical + alerts.counts.warning + alerts.counts.information;
  return [hero(data), totals([[counts.students, 'Mahasiswa aktif', '/mahasiswa'], [counts.lecturers, 'Dosen aktif', '/dosen'], [counts.courses, 'Mata kuliah', '/mata-kuliah'], [counts.classes, 'Kelas semester ini', '/kelas'],
    [fmt.number(grades.average), 'Rata-rata nilai akhir', '/nilai'], [open, 'Alert terbuka', '/alert', alerts.counts.critical > 0], [(email.pending ?? 0) + (email.retrying ?? 0), 'Email dalam antrean', '/notifikasi#email', email.failed > 0]]),
  columns([comparison(data), letters(data), trendCard(data)], [alertCard(data), automationCard(data)]), activityCard(data)];
}

function hero({ semester, attendance, threshold }) {
  const measured = attendance.classes.filter((item) => item.percent !== null);
  const scene = el('div', { class: 'scene', role: 'img', 'aria-label': `Kehadiran per kelas. ${measured.map((item) => `${item.label} ${fmt.percent(item.percent)}`).join(', ')}` });
  const tip = el('div', { class: 'scene-tip', hidden: true });
  const control = motionButton();
  const flat = () => { control.node.hidden = true; scene.replaceChildren(measured.length ? flatBars(measured, threshold) : el('div', { class: 'flat-bars' }, el('p', {}, 'Grafik muncul setelah presensi pertama disimpan.'))); };
  scene.addEventListener('flat', flat);
  if (measured.length && measured.length <= 12) {
    scene.append(tip, el('p', { class: 'scene-note' }, `Batas ${fmt.percent(threshold)}`));
    whenVisible(scene, async () => control.connect((await import('../scenes/bars.js')).default(scene, {
      classes: measured, threshold, playing: motion() === 'aktif',
      onPick: (item) => { tip.hidden = !item; if (item) tip.replaceChildren(el('strong', {}, item.label), `Kehadiran ${fmt.percent(item.percent)}. ${item.risk} peserta di bawah batas.`); },
    })));
  } else flat();
  return el('section', { class: 'hero admin' },
    el('div', { class: 'hero-text' }, el('h1', {}, greeting()), el('p', {}, semester ?? 'Belum ada semester aktif'),
      el('div', { class: 'bottom' }, el('strong', { class: 'figure num' }, fmt.percent(attendance.average)), el('p', {}, 'rata-rata kehadiran semua kelas')),
      el('p', {}, attendance.at_risk ? `${attendance.at_risk} peserta kelas berada di bawah batas ${fmt.percent(threshold)}.` : `Semua peserta kelas memenuhi batas ${fmt.percent(threshold)}.`),
      el('p', {}, el('a', { class: 'btn slim', href: '/presensi' }, 'Lihat presensi'))),
    scene, control.node);
}

// Gerakan yang berjalan terus harus bisa dihentikan. Tombol ini mengubah preferensi animasi yang sama dengan halaman Profil.
function motionButton() {
  let scene;
  const paint = () => { node.textContent = motion() === 'aktif' ? 'Jeda animasi' : 'Putar animasi'; scene?.play(motion() === 'aktif'); };
  const node = el('button', { type: 'button', class: 'motion', onclick: () => savePrefs({ motion: motion() === 'aktif' ? 'minimal' : 'aktif' }).catch(() => { /* Pilihan berlaku untuk halaman ini saja. */ }) });
  addEventListener('tampilan', paint);
  paint();
  return { node, connect(value) { scene = value; paint(); } };
}

const flatBars = (classes, threshold) => el('div', { class: 'flat-bars' }, classes.map((item) => el('div', {}, el('span', {}, item.label),
  el('span', { class: 'bar', 'data-zone': item.zone }, el('i', { 'width%': item.percent }), el('b', { 'left%': threshold })), el('strong', { class: 'num' }, fmt.percent(item.percent)))));

const comparison = ({ grades }) => card('Perbandingan nilai antar kelas', more('/nilai', 'Lihat nilai'), grades.classes.length ? rankChart(grades.classes.map((row) => ({ id: row.id, label: row.label, value: row.average })), 'Rata-rata nilai akhir')
  : state('Belum ada nilai akhir', 'Nilai akhir muncul setelah semua komponen lengkap.'));

function letters({ grades }) {
  return card('Sebaran nilai huruf', null, grades.total ? [columnChart(grades.letters.map((row) => row.letter), grades.letters.map((row) => row.count), 'Jumlah nilai'), el('p', { class: 'small muted' }, `${grades.passed} dari ${grades.total} nilai akhir memenuhi syarat lulus.`)]
    : state('Belum ada nilai akhir', 'Nilai akhir muncul setelah semua komponen lengkap.'));
}

export function workerBanner(worker) {
  return el('div', { class: `worker ${worker.online ? 'on' : ''}` }, badge(worker.online ? 'success' : 'warning', worker.online ? 'Worker aktif' : 'Worker mati'),
    el('span', { class: 'small' }, worker.online ? `Berjalan di ${worker.host} sejak ${fmt.time(worker.started_at)}` : worker.last_beat_at ? `Terakhir aktif ${fmt.time(worker.last_beat_at)}. Jadwal tidak berjalan.` : 'Belum pernah dijalankan. Jadwal tidak berjalan.'));
}

function automationCard({ automation: { worker, jobs, today } }) {
  return card('Scheduler dan worker', more('/otomatisasi', 'Atur jadwal'), workerBanner(worker),
    el('p', { class: 'small muted' }, `Hari ini ${today.success ?? 0} eksekusi berhasil, ${today.failed ?? 0} gagal.`), el('br'),
    el('ul', { class: 'feed' }, jobs.map((job) => el('li', {}, el('div', { class: 'grow' }, job.name, el('div', { class: 'small muted' }, job.last ? `Terakhir ${fmt.time(job.last)}` : 'Belum pernah berjalan')),
      job.enabled ? job.status && badge(job.status, job.status === 'failed' ? 'Gagal' : undefined) : badge('nonaktif')))));
}

const activityCard = ({ activities }) => card('Aktivitas sistem terbaru', more('/log', 'Lihat semua'),
  el('ul', { class: 'feed' }, activities.map((item) => el('li', {}, el('div', { class: 'grow' }, item.text, el('div', { class: 'small muted' }, `${item.actor}, ${fmt.time(item.at)}`))))));
