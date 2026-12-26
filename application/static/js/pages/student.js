import { api } from '../core/api.js';
import { avatar, el, fmt } from '../core/dom.js';
import { act, badge, button, facts, pageHead, passBadge, presence, state } from '../core/ui.js';
import { historyDialog } from '../features/grades.js';

export default async function student(id) {
  const data = await api.get(`/students/${id}`);
  const cell = (label, value, className = '') => el('td', { 'data-label': label, class: className }, value);
  return [pageHead('Detail mahasiswa'),
    el('div', { class: 'stack' },
      el('section', { class: 'card pad identity' }, avatar(data, true), el('div', {}, el('h2', {}, data.name), el('p', { class: 'muted' }, data.email ?? 'Email belum diisi')),
        facts([['NIM', data.nim], ['Angkatan', data.entry_year], ['Program studi', data.program], ['Status', badge(data.status)], ['Telepon', data.phone], ['Akun login', data.has_account ? 'Ada' : 'Belum ada']])),
      el('section', { class: 'card' }, data.classes.length ? el('div', { class: 'table-wrap' }, el('table', { class: 'cards' },
        el('thead', {}, el('tr', {}, [['Kelas'], ['Kehadiran', 'num'], ['Nilai akhir', 'num'], ['Huruf'], ['Status'], ['']].map(([label, className]) => el('th', { scope: 'col', class: className }, label || el('span', { class: 'sr-only' }, 'Tindakan'))))),
        el('tbody', {}, data.classes.map((row) => el('tr', {}, cell('Kelas', el('div', {}, el('a', { href: `/kelas/${row.class_id}` }, row.class_label), el('div', { class: 'small muted' }, row.semester_name)), 'cell-lead'), cell('Kehadiran', presence(row), 'num'),
          cell('Nilai akhir', el('strong', {}, fmt.number(row.final_score)), 'num'), cell('Huruf', row.letter ?? '-'), cell('Status', el('div', {}, passBadge(row), row.missing.length > 0 && el('div', { class: 'small muted' }, `Menunggu ${row.missing.join(', ')}`))),
          el('td', { class: 'cell-actions-td' }, button('Riwayat', { kind: 'quiet', slim: true, 'aria-label': `Riwayat nilai ${row.class_label}`, onclick: (event) => act(event.currentTarget, () => historyDialog(row)) }))))))) : state('Belum mengikuti kelas')))];
}
