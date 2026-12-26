import { api } from '../core/api.js';
import { el, person } from '../core/dom.js';
import { act, badge, button, pageHead, secretDialog } from '../core/ui.js';
import { resource } from '../core/resource.js';

const STATUS = [['aktif', 'Aktif'], ['nonaktif', 'Nonaktif']];

export default async function lecturers() {
  const list = resource({
    path: '/lecturers', noun: 'dosen', name: (row) => row.name,
    fields: [{ name: 'nidn', label: 'NIDN', required: true, maxlength: 20 }, { name: 'name', label: 'Nama lengkap', required: true, maxlength: 120 },
      { name: 'email', label: 'Email', type: 'email' }, { name: 'phone', label: 'Telepon', type: 'tel', maxlength: 20 },
      { name: 'program', label: 'Program studi', required: true, maxlength: 80 }, { name: 'status', label: 'Status', type: 'select', required: true, options: STATUS }],
    extra: (row, refresh) => (row.has_account ? [] : [button('Buat akun', { kind: 'quiet', slim: true, 'aria-label': `Buat akun ${row.name}`, onclick: async (event) => {
      const account = await act(event.currentTarget, () => api.post(`/lecturers/${row.id}/account`));
      if (account) { secretDialog(account.username, account.temporary_password); refresh(); }
    } })]),
    table: {
      searchLabel: 'Cari NIDN, nama, atau email', filters: [{ name: 'status', label: 'Semua status', options: STATUS }],
      columns: [{ label: 'Nama', sort: 'name', lead: true, value: (row) => person(row, row.email ?? 'Email belum diisi', `/dosen/${row.id}`) }, { label: 'NIDN', sort: 'nidn', value: (row) => el('span', { class: 'num' }, row.nidn) },
        { label: 'Program studi', sort: 'program', value: (row) => row.program }, { label: 'Status', value: (row) => badge(row.status) }],
      empty: ['Belum ada dosen', 'Tambahkan dosen sebelum membuat kelas.'],
    },
  });
  return [pageHead('Dosen', null, list.add), list.node];
}
