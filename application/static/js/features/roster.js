// Daftar hadir satu pertemuan: foto, identitas, status, waktu, dan keterangan.
import { api, query } from '../core/api.js';
import { el, fmt, person } from '../core/dom.js';
import { act, badge, button, errorState, exportButtons, loading, state } from '../core/ui.js';
import { celebrate } from '../core/celebrate.js';
import { importDialog } from './files.js';

const STATUS = [['hadir', 'Hadir'], ['izin', 'Izin'], ['sakit', 'Sakit'], ['alpa', 'Alpa']];
const cell = (label, content, className = '') => el('td', { 'data-label': label, class: className }, content);
const option = (value, label, selected) => el('option', { value: String(value), selected: String(value) === String(selected ?? '') }, label);

export async function rosterTab() {
  const classes = await api.get('/classes?active=true&per_page=100');
  if (!classes.length) return el('section', { class: 'card' }, state('Belum ada kelas di semester aktif'));
  const wanted = new URLSearchParams(location.search), today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
  const classPick = el('select', { 'aria-label': 'Kelas', onchange: () => openClass() }, classes.map((item) => option(item.id, item.label, wanted.get('kelas'))));
  const meetingPick = el('select', { 'aria-label': 'Pertemuan', onchange: () => openMeeting() });
  const body = el('div');
  const klass = () => classes.find((item) => item.id === Number(classPick.value));

  async function openClass(meetingId) {
    body.replaceChildren(loading(4));
    try {
      const rows = (await api.get(`/attendance/classes/${classPick.value}/meetings`)).filter((row) => row.status !== 'batal' && row.date <= today);
      const pending = rows.find((row) => row.status === 'terjadwal') ?? rows.at(-1);
      meetingPick.replaceChildren(...rows.map((row) => option(row.id, `Pertemuan ${row.number}, ${fmt.date(row.date)}${row.status === 'terjadwal' ? ' (belum diisi)' : ''}`, meetingId ?? pending?.id)));
      meetingPick.disabled = !rows.length;
      if (rows.length) await openMeeting(); else body.replaceChildren(el('section', { class: 'card' }, state('Belum ada pertemuan yang berlangsung', 'Presensi bisa diisi mulai hari pertemuan.')));
    } catch (error) { body.replaceChildren(errorState(error, () => openClass(meetingId))); }
  }
  async function openMeeting() {
    history.replaceState(null, '', `/presensi${query({ kelas: classPick.value, pertemuan: meetingPick.value })}#daftar`);
    body.replaceChildren(loading(6));
    try { body.replaceChildren(sheet(await api.get(`/attendance/meetings/${meetingPick.value}`), klass(), () => openClass(meetingPick.value))); } catch (error) { body.replaceChildren(errorState(error, openMeeting)); }
  }
  openClass(wanted.get('pertemuan'));
  return el('div', { class: 'stack' }, el('section', { class: 'card toolbar' }, el('label', { class: 'small muted' }, 'Kelas'), classPick, el('label', { class: 'small muted' }, 'Pertemuan'), meetingPick), body);
}

function sheet(meeting, klass, reload) {
  if (!meeting.items.length) return el('section', { class: 'card' }, state('Kelas ini belum memiliki peserta'));
  const filter = { q: '', status: '', year: '' };
  const lines = meeting.items.map((row) => {
    const line = { row, status: row.status, note: row.note ?? '', time: row.arrived_at ?? '' };
    const time = el('input', { class: 'input', type: 'time', value: line.time, 'aria-label': `Waktu hadir ${row.name}`, oninput: (event) => { line.time = event.target.value; paint(); } });
    const note = el('input', { class: 'input', type: 'text', maxlength: '160', value: line.note, placeholder: 'Keterangan', 'aria-label': `Keterangan ${row.name}`, oninput: (event) => { line.note = event.target.value; paint(); } });
    const timeCell = cell('Waktu hadir', time), noteCell = cell('Keterangan', note, 'cell-wide');
    line.sync = () => {
      time.hidden = line.status !== 'hadir';
      note.hidden = !['izin', 'sakit'].includes(line.status);
      timeCell.classList.toggle('cell-blank', time.hidden);
      noteCell.classList.toggle('cell-blank', note.hidden);
      for (const input of choices.querySelectorAll('input')) input.checked = input.value === line.status;
    };
    const choices = el('div', { class: 'segments', role: 'radiogroup', 'aria-label': `Presensi ${row.name}` }, STATUS.map(([key, label]) => el('label', {}, el('input', { type: 'radio', name: `p${row.enrollment_id}`, value: key, onchange: () => { line.status = key; line.sync(); paint(); } }), el('span', {}, label))));
    line.read = () => ({ enrollment_id: row.enrollment_id, status: line.status, note: ['izin', 'sakit'].includes(line.status) ? line.note.trim() || null : null, arrived_at: line.status === 'hadir' ? line.time || null : null });
    line.changed = () => { const now = line.read(); return now.status !== row.status || now.note !== (row.note || null) || now.arrived_at !== (row.arrived_at || null); };
    line.node = el('tr', {}, cell('Nama', person(row, `${row.nim}, angkatan ${row.entry_year}`, `/mahasiswa/${row.student_id}`), 'cell-lead'), cell('Status', choices, 'cell-wide'), timeCell, noteCell);
    line.sync();
    return line;
  });
  const years = [...new Set(meeting.items.map((row) => row.entry_year))].sort();
  const none = el('div', { hidden: true }, state('Tidak ada yang cocok', 'Ubah kata kunci atau filter Anda.'));
  const show = () => {
    let visible = 0;
    lines.forEach((line) => {
      const match = (!filter.q || `${line.row.name} ${line.row.nim}`.toLowerCase().includes(filter.q)) && (!filter.status || (line.status ?? 'kosong') === filter.status) && (!filter.year || line.row.entry_year === Number(filter.year));
      line.node.hidden = !match;
      visible += match;
    });
    none.hidden = visible > 0;
  };
  const info = el('span', { class: 'small muted', role: 'status' });
  const paint = () => {
    const missing = lines.filter((line) => !line.status).length, dirty = lines.some((line) => line.changed());
    const counts = STATUS.map(([key, label]) => `${lines.filter((line) => line.status === key).length} ${label.toLowerCase()}`).join(', ');
    info.textContent = missing ? `${missing} peserta belum dipilih. ${counts}.` : `${counts}.${dirty ? ' Belum disimpan.' : ''}`;
    save.disabled = Boolean(missing) || !dirty;
  };
  const save = button('Simpan presensi', { kind: 'primary', onclick: async () => {
    const result = await act(save, () => api.put(`/attendance/meetings/${meeting.id}/records`, { items: lines.map((line) => line.read()) }),
      (data) => `Presensi disimpan.${data.alerts.created ? ` ${data.alerts.created} peringatan baru dibuat.` : ''}${data.alerts.resolved ? ` ${data.alerts.resolved} peringatan pulih.` : ''}`);
    if (result) { removeEventListener('beforeunload', guard); celebrate(save); reload(); }
  } });
  const guard = (event) => { if (card.isConnected && lines.some((line) => line.status && line.changed())) event.preventDefault(); };
  addEventListener('beforeunload', guard);
  const all = button('Tandai sisanya hadir', { slim: true, iconName: 'check', onclick: () => { lines.filter((line) => !line.status).forEach((line) => { line.status = 'hadir'; line.sync(); }); show(); paint(); } });
  all.hidden = lines.every((line) => line.status);
  const card = el('section', { class: 'card' },
    el('div', { class: 'toolbar' }, el('div', { class: 'grow' }, el('h2', {}, `${meeting.class_label}, pertemuan ${meeting.number}`), el('div', { class: 'actions small muted' }, fmt.day(meeting.date), badge(meeting.status), meeting.topic)), el('div', { class: 'actions' }, button('Isi dari berkas', { slim: true, iconName: 'upload', onclick: () => importDialog('presensi', klass, reload) }), exportButtons((format) => `/attendance/meetings/${meeting.id}/export?format=${format}`, 'Daftar hadir diunduh.'))),
    el('div', { class: 'toolbar' }, el('input', { type: 'search', placeholder: 'Cari nama atau NIM', 'aria-label': 'Cari nama atau NIM', oninput: (event) => { filter.q = event.target.value.trim().toLowerCase(); show(); } }),
      el('select', { 'aria-label': 'Filter status', onchange: (event) => { filter.status = event.target.value; show(); } }, option('', 'Semua status'), STATUS.map(([key, label]) => option(key, label)), option('kosong', 'Belum dipilih')),
      el('select', { 'aria-label': 'Filter angkatan', onchange: (event) => { filter.year = event.target.value; show(); } }, option('', 'Semua angkatan'), years.map((year) => option(year, `Angkatan ${year}`))), all),
    el('div', { class: 'table-wrap' }, el('table', { class: 'cards roster' }, el('thead', {}, el('tr', {}, ['Mahasiswa', 'Status', 'Waktu hadir', 'Keterangan'].map((label) => el('th', { scope: 'col' }, label)))), el('tbody', {}, lines.map((line) => line.node)))), none,
    el('div', { class: 'save-bar' }, info, save));
  paint();
  return card;
}
