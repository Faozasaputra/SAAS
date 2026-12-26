import { el, isAdmin } from '../core/dom.js';
import { badge, pageHead } from '../core/ui.js';
import { resource } from '../core/resource.js';

export default async function courses() {
  const list = resource({
    path: '/courses', noun: 'mata kuliah', name: (row) => row.name, editable: isAdmin,
    fields: [{ name: 'code', label: 'Kode', required: true, maxlength: 20 }, { name: 'credits', label: 'SKS', type: 'number', min: 1, max: 6, required: true, value: 3 },
      { name: 'name', label: 'Nama mata kuliah', required: true, maxlength: 120, full: true }, { name: 'is_active', label: 'Mata kuliah aktif', type: 'checkbox', value: true }],
    table: {
      searchLabel: 'Cari kode atau nama', filters: [{ name: 'is_active', label: 'Semua status', options: [['true', 'Aktif'], ['false', 'Nonaktif']] }],
      columns: [{ label: 'Mata kuliah', sort: 'name', lead: true, value: (row) => el('strong', {}, row.name) }, { label: 'Kode', sort: 'code', value: (row) => row.code },
        { label: 'SKS', sort: 'credits', num: true, value: (row) => row.credits }, { label: 'Pengampu semester ini', value: (row) => row.lecturers.join(', ') || 'Belum ada' },
        { label: 'Status', value: (row) => badge(row.is_active ? 'aktif' : 'nonaktif') }],
      empty: ['Belum ada mata kuliah'],
    },
  });
  return [pageHead('Mata kuliah', isAdmin && 'Pengampu ditentukan saat Anda membuat kelas.', isAdmin && list.add), list.node];
}
