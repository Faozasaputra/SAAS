// Detail tugas: mahasiswa mengumpulkan, dosen memeriksa dan memberi nilai.
import { api, download } from '../core/api.js';
import { el, fmt, isStudent, person } from '../core/dom.js';
import { act, badge, button, facts, modal, pageHead, state } from '../core/ui.js';
import { celebrate } from '../core/celebrate.js';
import { assignmentDialog, kindName, studentStatus } from '../features/assignments.js';
import { dropZone } from '../features/files.js';

export default async function assignment(id) {
  const root = el('div', { class: 'stack' });
  const load = async () => {
    const data = await api.get(`/assignments/${id}`);
    root.replaceChildren(
      pageHead(data.title, `${data.class_label}, pertemuan ${data.meeting_number}`, !isStudent && button('Ubah tugas', { onclick: (event) => act(event.currentTarget, () => assignmentDialog({ id: data.class_id, label: data.class_label }, data, load)) })),
      el('section', { class: 'card pad stack' }, facts([['Jenis', kindName[data.kind]], ['Batas waktu', `${fmt.time(data.due_at)}${data.allow_late ? '' : ', tidak bisa terlambat'}`], ['Bobot', data.component_id ? `${fmt.number(data.weight)}% nilai akhir, komponen ${data.component_name}` : 'Latihan tanpa bobot'], ['Status', isStudent ? studentStatus(data) : badge(data.status)]]),
        data.description && el('p', { class: 'prose' }, data.description)),
      isStudent ? work(data, load) : await review(data, load));
  };
  await load();
  return root;
}

const attachment = (row) => button(row.file_name, { slim: true, iconName: 'download', 'aria-label': `Unduh ${row.file_name}`, onclick: (event) => act(event.currentTarget, () => download(`/submissions/${row.id}/file`)) });
const answer = (row) => [row.answer && el('p', { class: 'prose' }, row.answer), row.link && el('p', {}, el('a', { href: row.link, target: '_blank', rel: 'noopener noreferrer' }, row.link)), row.file_name && el('div', {}, attachment(row))];

function work(data, reload) {
  const row = data.submission, graded = row?.score !== null && row?.score !== undefined;
  const past = new Date(data.due_at) < Date.now(), open = data.status === 'aktif' && !graded && (!past || data.allow_late);
  const summary = row && el('section', { class: 'card pad stack' }, el('header', {}, el('h2', {}, graded ? `Nilai ${fmt.number(row.score)}` : 'Pengumpulan Anda'), row.submitted_at && el('span', { class: 'small muted' }, `Dikumpulkan ${fmt.time(row.submitted_at)}${row.late ? ', terlambat' : ''}`)),
    row.feedback && el('p', { class: 'notice good prose' }, row.feedback), answer(row));
  if (!open) return summary || el('section', { class: 'card' }, state(graded ? 'Tugas sudah dinilai' : 'Pengumpulan ditutup', 'Hubungi dosen bila Anda perlu mengumpulkan.'));
  let file = null;
  const text = el('textarea', { id: 'jawaban', maxlength: '10000' }, row?.answer ?? ''), link = el('input', { id: 'tautan', type: 'url', placeholder: 'https://', maxlength: '500', value: row?.link ?? '' });
  const chosen = el('p', { class: 'small', role: 'status' }, row?.file_name ? `Berkas tersimpan: ${row.file_name}` : ''), error = el('p', { class: 'notice bad', role: 'alert', hidden: true });
  const send = button(row ? 'Perbarui pengumpulan' : 'Kumpulkan tugas', { kind: 'primary', onclick: async () => {
    const form = new FormData();
    form.append('answer', text.value);
    form.append('link', link.value.trim());
    if (file) form.append('file', file);
    error.hidden = true;
    send.disabled = true;
    try { await api.post(`/assignments/${data.id}/submission`, form); celebrate(send); await reload(); } catch (failure) { error.textContent = Object.values(failure.fields ?? {})[0] ?? failure.message; error.hidden = false; send.disabled = false; }
  } });
  return el('div', { class: 'stack' }, summary, el('section', { class: 'card pad stack' }, el('h2', {}, row ? 'Ganti pengumpulan' : 'Kumpulkan tugas'), past && el('p', { class: 'notice warn' }, 'Batas waktu sudah lewat. Pengumpulan akan ditandai terlambat.'), error,
    el('div', { class: 'field' }, el('label', { for: 'jawaban' }, 'Jawaban'), text), el('div', { class: 'field' }, el('label', { for: 'tautan' }, 'Tautan'), link),
    el('div', { class: 'field' }, el('strong', { class: 'small' }, 'Berkas'), dropZone({ hint: 'PDF, Word, Excel, PowerPoint, ZIP, gambar, atau teks. Maksimal 10 MB.', onFile: (value) => { file = value; chosen.textContent = `Berkas dipilih: ${value.name}`; } }), chosen), el('div', {}, send)));
}

async function review(data, reload) {
  const rows = await api.get(`/assignments/${data.id}/submissions`);
  if (!rows.length) return el('section', { class: 'card' }, state('Kelas ini belum memiliki peserta'));
  const cell = (label, content, className = '') => el('td', { 'data-label': label, class: className }, content);
  const kindOf = ({ submission: item }) => (item?.score !== null && item?.score !== undefined ? 'dinilai' : item?.submitted_at ? 'menunggu' : 'kosong');
  const lines = rows.map((row) => {
    const item = row.submission, before = { score: item?.score ?? null, feedback: item?.feedback ?? '' };
    const score = el('input', { class: 'input num', type: 'text', inputmode: 'decimal', value: before.score === null ? '' : String(before.score).replace('.', ','), 'aria-label': `Nilai ${row.name}` });
    const feedback = el('input', { class: 'input', type: 'text', maxlength: '1000', value: before.feedback, placeholder: 'Tulis feedback', 'aria-label': `Feedback ${row.name}` });
    const read = () => { const text = score.value.trim().replace(',', '.'); return text === '' ? null : Number(text); };
    const line = { row, read, feedback, valid: () => read() === null || (read() >= 0 && read() <= 100), changed: () => read() !== before.score || feedback.value.trim() !== before.feedback };
    for (const input of [score, feedback]) input.addEventListener('input', () => { score.setAttribute('aria-invalid', String(!line.valid())); paint(); });
    line.node = el('tr', {}, cell('Nama', person(row), 'cell-lead'),
      cell('Pengumpulan', item?.submitted_at ? el('div', { class: 'actions' }, el('span', { class: 'small' }, fmt.time(item.submitted_at)), item.late && badge('warning', 'Terlambat'), button('Lihat', { slim: true, 'aria-label': `Lihat pengumpulan ${row.name}`, onclick: () => modal(`Pengumpulan ${row.name}`, answer(item)) })) : el('span', { class: 'muted small' }, 'Belum mengumpulkan')),
      cell('Nilai', score, 'num'), cell('Feedback', feedback, 'cell-wide'));
    return line;
  });
  const info = el('span', { class: 'small muted', role: 'status' });
  const paint = () => {
    const total = lines.filter((line) => line.changed()).length, valid = lines.every((line) => line.valid());
    save.disabled = !total || !valid;
    info.textContent = !valid ? 'Rentang nilai 0 sampai 100.' : total ? `${total} peserta berubah dan belum disimpan.` : 'Tidak ada perubahan.';
  };
  const save = button('Simpan penilaian', { kind: 'primary', onclick: async () => {
    const items = lines.filter((line) => line.changed()).map((line) => ({ enrollment_id: line.row.enrollment_id, score: line.read(), feedback: line.feedback.value.trim() || null }));
    if (await act(save, () => api.put(`/assignments/${data.id}/scores`, { items }), `${items.length} penilaian disimpan.${data.component_id ? ' Nilai akhir ikut dihitung ulang.' : ''}`)) reload();
  } });
  paint();
  const count = (kind) => rows.filter((row) => kindOf(row) === kind).length;
  const filter = el('select', { 'aria-label': 'Filter pengumpulan', onchange: () => lines.forEach((line) => { line.node.hidden = Boolean(filter.value) && kindOf(line.row) !== filter.value; }) },
    [['', `Semua peserta (${rows.length})`], ['menunggu', `Perlu dinilai (${count('menunggu')})`], ['dinilai', `Sudah dinilai (${count('dinilai')})`], ['kosong', `Belum mengumpulkan (${count('kosong')})`]].map(([key, label]) => el('option', { value: key }, label)));
  return el('section', { class: 'card' }, el('div', { class: 'toolbar' }, el('h2', {}, 'Pengumpulan'), filter), el('div', { class: 'table-wrap' }, el('table', { class: 'cards' }, el('thead', {}, el('tr', {}, [['Mahasiswa'], ['Pengumpulan'], ['Nilai', 'num'], ['Feedback']].map(([label, className]) => el('th', { scope: 'col', class: className }, label)))), el('tbody', {}, lines.map((line) => line.node)))),
    el('div', { class: 'save-bar' }, info, save));
}
