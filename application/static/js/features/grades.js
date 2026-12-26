// Tab Nilai: komposisi per kelas, pengisian nilai, riwayat, dan tampilan mahasiswa.
import { api, query } from '../core/api.js';
import { el, fmt, icon, isStudent, person } from '../core/dom.js';
import { act, button, exportButtons, modal, passBadge, state } from '../core/ui.js';
import { control } from '../core/form.js';
import { importDialog } from './files.js';

const KINDS = [['tugas', 'Tugas'], ['uts', 'UTS'], ['uas', 'UAS'], ['lainnya', 'Lainnya']];
const SOURCE = { manual: 'diketik', tugas: 'penilaian tugas', berkas: 'berkas', komposisi: 'perubahan komposisi' };
const cell = (label, content, className = '') => el('td', { 'data-label': label, class: className }, content);

export function weightBar(parts) {
  const bar = el('div', { class: 'weights', role: 'img', 'aria-label': `Komposisi nilai. ${parts.map((part) => `${part.name} ${fmt.number(part.weight)}%`).join(', ')}` },
    parts.map((part) => { const node = el('span', { class: part.rest ? 'rest' : '', title: `${part.name} ${fmt.number(part.weight)}%` }, `${part.name} ${fmt.number(part.weight)}%`); node.style.flexGrow = part.weight; node.style.flexBasis = '0'; return node; }));
  return bar;
}

export async function historyDialog(row) {
  const rows = await api.get(`/grades/enrollments/${row.enrollment_id}/history`);
  modal(`Riwayat nilai ${row.name}`, rows.length ? el('ul', { class: 'feed' }, rows.map((item) => el('li', {}, el('div', { class: 'grow' }, el('strong', {}, item.item), el('div', { class: 'small muted' }, `${item.by}, lewat ${SOURCE[item.source]}, ${fmt.time(item.at)}`)),
    el('span', { class: 'num' }, `${item.old === null ? 'kosong' : fmt.number(item.old)} menjadi `, el('strong', {}, item.new === null ? 'kosong' : fmt.number(item.new)))))) : state('Belum ada perubahan nilai'));
}

export async function gradesTab(klass) {
  const { data: rows, meta } = await api.page(`/grades?class_id=${klass.id}`);
  const parts = meta.components[klass.id] ?? await api.get(`/grades/classes/${klass.id}/components`);
  if (isStudent) return rows.length ? own(rows[0], parts) : el('section', { class: 'card' }, state('Belum ada nilai'));
  let card;
  const reload = async () => card.replaceWith(await gradesTab(klass));
  const head = el('section', { class: 'card pad stack' }, el('header', {}, el('h2', {}, 'Komposisi nilai'), el('div', { class: 'actions' }, button('Atur komposisi', { slim: true, iconName: 'sliders', onclick: () => compositionDialog(klass, parts, reload) }))),
    weightBar(parts), el('p', { class: 'small muted' }, 'Nilai akhir = jumlah nilai komponen x bobotnya. Nilai yang belum ada tidak dianggap nol, jadi nilai akhir muncul setelah semua komponen lengkap.'));
  card = el('div', { class: 'stack' }, head, rows.length ? sheet(klass, rows, parts, reload) : el('section', { class: 'card' }, state('Belum ada peserta', 'Nilai bisa diisi setelah kelas memiliki peserta.')));
  return card;
}

function sheet(klass, rows, parts, reload) {
  const lines = rows.map((row) => {
    const total = el('strong', { class: 'num' }, fmt.number(row.final_score)), letter = el('span', {}, row.letter ?? '-'), status = el('span', {}, passBadge(row));
    const fields = parts.map((part) => {
      if (part.from_assignments) return { part, node: el('span', { class: 'num', title: 'Dihitung dari tugas' }, fmt.number(row.scores[part.id])) };
      const before = row.scores[part.id];
      const input = el('input', { class: 'input num', type: 'text', inputmode: 'decimal', value: before === null ? '' : String(before).replace('.', ','), 'aria-label': `${part.name} ${row.name}` });
      const read = () => { const text = input.value.trim().replace(',', '.'); return text === '' ? null : Number(text); };
      return { part, node: input, read, valid: () => read() === null || (read() >= 0 && read() <= 100), changed: () => read() !== before };
    });
    const editable = fields.filter((field) => field.read);
    const line = { row, fields: editable, changed: () => editable.some((field) => field.changed()), valid: () => editable.every((field) => field.valid()) };
    editable.forEach((field) => field.node.addEventListener('input', () => {
      field.node.setAttribute('aria-invalid', String(!field.valid()));
      const dirty = line.changed();
      total.textContent = dirty ? '...' : fmt.number(row.final_score);
      letter.textContent = dirty ? '-' : row.letter ?? '-';
      status.replaceChildren(dirty ? el('span', { class: 'small muted' }, 'Belum disimpan') : passBadge(row));
      paint();
    }));
    line.node = el('tr', {}, cell('Nama', person(row), 'cell-lead'), fields.map((field) => cell(`${field.part.name} (${fmt.number(field.part.weight)}%)`, field.node, 'num')),
      cell('Nilai akhir', total, 'num'), cell('Huruf', letter), cell('Status', status), el('td', { class: 'cell-actions-td' }, el('button', { type: 'button', class: 'icon-button', 'aria-label': `Riwayat nilai ${row.name}`, title: 'Riwayat nilai', onclick: (event) => act(event.currentTarget, () => historyDialog(row)) }, icon('history'))));
    return line;
  });
  const heads = [['Nama'], ...parts.map((part) => [[part.name, el('div', { class: 'small' }, `${fmt.number(part.weight)}%${part.from_assignments ? ', dari tugas' : ''}`)], 'num']), ['Nilai akhir', 'num'], ['Huruf'], ['Status'], [el('span', { class: 'sr-only' }, 'Tindakan')]];
  const table = el('table', { class: 'cards' }, el('thead', {}, el('tr', {}, heads.map(([label, className]) => el('th', { scope: 'col', class: className }, label)))), el('tbody', {}, lines.map((line) => line.node)));
  const info = el('span', { class: 'small muted' });
  const save = button('Simpan nilai', { kind: 'primary', onclick: async () => {
    const items = lines.filter((line) => line.changed()).map((line) => ({ enrollment_id: line.row.enrollment_id, scores: line.fields.filter((field) => field.changed()).map((field) => ({ component_id: field.part.id, score: field.read() })) }));
    const done = await act(save, () => api.put(`/grades/classes/${klass.id}`, { items }), `Nilai ${items.length} peserta disimpan dan nilai akhir dihitung.`);
    if (done) { removeEventListener('beforeunload', guard); reload(); }
  } });
  const guard = (event) => { if (card.isConnected && lines.some((line) => line.changed())) event.preventDefault(); };
  addEventListener('beforeunload', guard);
  const paint = () => {
    const total = lines.filter((line) => line.changed()).length, valid = lines.every((line) => line.valid());
    save.disabled = !total || !valid;
    info.textContent = !valid ? 'Perbaiki nilai yang ditandai. Rentang nilai 0 sampai 100.' : total ? `${total} peserta berubah dan belum disimpan.` : 'Tidak ada perubahan.';
  };
  paint();
  const card = el('section', { class: 'card' }, el('div', { class: 'toolbar' }, button('Isi dari berkas', { slim: true, iconName: 'upload', onclick: () => importDialog('nilai', klass, reload) }),
    exportButtons((format) => `/reports/nilai${query({ format, class_id: klass.id })}`, 'Laporan nilai diunduh.')), el('div', { class: 'table-wrap' }, table), el('div', { class: 'save-bar' }, info, save));
  return card;
}

function own(row, parts) {
  return el('section', { class: 'card pad stack' }, el('header', {}, el('div', {}, el('p', { class: 'muted small' }, 'Nilai akhir'), el('p', {}, el('strong', { class: 'num' }, row.final_score === null ? 'Belum lengkap' : `${fmt.number(row.final_score)} (${row.letter})`))), passBadge(row)),
    row.missing.length > 0 && el('p', { class: 'notice' }, `Belum dinilai: ${row.missing.join(', ')}. ${fmt.number(row.assessed)}% bobot sudah dinilai.`), weightBar(parts),
    el('ul', { class: 'feed' }, parts.map((part) => el('li', {}, el('div', { class: 'grow' }, el('strong', {}, part.name), el('div', { class: 'small muted' }, `Bobot ${fmt.number(part.weight)}%${part.from_assignments ? ', dihitung dari tugas' : ''}`)),
      el('strong', { class: 'num' }, row.scores[part.id] === null ? 'Belum ada' : fmt.number(row.scores[part.id]))))),
    el('div', {}, button('Riwayat nilai', { slim: true, iconName: 'history', onclick: (event) => act(event.currentTarget, () => historyDialog(row)) })));
}

function compositionDialog(klass, parts, done) {
  const rows = el('div', { class: 'stack' }), message = el('p', { class: 'notice bad', role: 'alert', hidden: true }), meter = el('p', { class: 'small', role: 'status' }), preview = el('div');
  const add = (part = { name: '', kind: 'tugas', weight: '' }) => {
    const fields = [control({ name: 'name', label: 'Nama', required: true, maxlength: 60 }, part.name), control({ name: 'kind', label: 'Jenis', type: 'select', required: true, options: KINDS }, part.kind), control({ name: 'weight', label: 'Bobot (%)', required: true, inputmode: 'decimal' }, String(part.weight).replace('.', ','))];
    const row = el('div', { class: 'part-row' }, fields.map((field) => field.wrapper), button('Hapus', { kind: 'quiet', slim: true, 'aria-label': `Hapus komponen ${part.name}`, onclick: () => { row.remove(); paint(); } }));
    row.read = () => ({ id: part.id ?? null, name: fields[0].read(), kind: fields[1].read(), weight: fields[2].read()?.replace(',', '.') ?? null });
    fields.forEach((field) => field.input.addEventListener('input', paint));
    rows.append(row);
  };
  const paint = () => {
    const items = [...rows.children].map((row) => row.read()), total = Math.round(items.reduce((sum, item) => sum + (Number(item.weight) || 0), 0) * 100) / 100;
    meter.textContent = total === 100 ? 'Total bobot 100%. Siap disimpan.' : `Total bobot ${fmt.number(total)}%. ${total < 100 ? `Kurang ${fmt.number(100 - total)}%.` : `Lebih ${fmt.number(total - 100)}%.`}`;
    save.disabled = total !== 100;
    const shown = items.filter((item) => Number(item.weight) > 0).map((item) => ({ name: item.name ?? 'Tanpa nama', weight: Number(item.weight) }));
    preview.replaceChildren(weightBar(total < 100 ? [...shown, { name: 'Sisa', weight: 100 - total, rest: true }] : shown));
  };
  const save = button('Simpan komposisi', { kind: 'primary', onclick: async () => {
    message.hidden = true;
    save.disabled = true;
    try {
      await api.put(`/grades/classes/${klass.id}/components`, { items: [...rows.children].map((row) => row.read()) });
      dialog.close();
      done();
    } catch (error) { message.textContent = Object.values(error.fields ?? {})[0] ?? error.message; message.hidden = false; save.disabled = false; }
  } });
  parts.forEach(add);
  paint();
  const dialog = modal(`Komposisi nilai ${klass.label}`, [el('p', { class: 'muted' }, 'Komposisi ini hanya berlaku untuk kelas ini. Total bobot harus 100%.'), message, preview, rows,
    el('div', {}, button('Tambah komponen', { slim: true, iconName: 'plus', onclick: () => { add(); paint(); } })), el('footer', {}, meter, button('Batal', { onclick: () => dialog.close() }), save)], { wide: true });
}
