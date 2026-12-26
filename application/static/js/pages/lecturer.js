import { api } from '../core/api.js';
import { avatar, el } from '../core/dom.js';
import { badge, facts, pageHead, state } from '../core/ui.js';

export default async function lecturer(id) {
  const data = await api.get(`/lecturers/${id}`);
  return [pageHead(data.name, `NIDN ${data.nidn}`), el('div', { class: 'stack' },
    el('section', { class: 'card pad identity' }, avatar(data, true), el('div', {}, el('h2', {}, data.name), el('p', { class: 'muted' }, data.email ?? 'Email belum diisi')), facts([['NIDN', data.nidn], ['Program studi', data.program], ['Status', badge(data.status)], ['Telepon', data.phone], ['Akun login', data.has_account ? 'Ada' : 'Belum ada']])),
    el('section', { class: 'card pad' }, el('header', {}, el('h2', {}, 'Kelas yang diampu')), data.classes.length
      ? el('ul', { class: 'feed' }, data.classes.map((row) => el('li', {}, el('div', { class: 'grow' }, el('a', { href: `/kelas/${row.id}` }, row.label), el('div', { class: 'small muted' }, [row.semester_name, row.schedule, row.room].filter(Boolean).join(', '))), el('span', { class: 'small' }, `${row.members} peserta`))))
      : state('Belum mengampu kelas')))];
}
