import { el, fmt } from '../core/dom.js';
import { badge, pageHead } from '../core/ui.js';
import { dataTable, remote } from '../core/table.js';

const CATEGORY = { login: ['info', 'Login'], crud: ['', 'Data'], import: ['info', 'Import'], export: ['info', 'Export'], automation: ['good', 'Otomatisasi'], error: ['bad', 'Error'] };

export default async function logs() {
  const list = dataTable({
    source: remote('/logs'), perPage: 30, searchLabel: 'Cari pengguna atau aktivitas', filters: [{ name: 'category', label: 'Semua kategori', options: Object.entries(CATEGORY).map(([key, [, label]]) => [key, label]) }],
    columns: [{ label: 'Aktivitas', lead: true, value: (row) => row.description }, { label: 'Kategori', value: (row) => { const node = badge('', CATEGORY[row.category][1]); node.className = `badge ${CATEGORY[row.category][0]}`; return node; } }, { label: 'Pengguna', value: (row) => row.actor }, { label: 'Alamat IP', value: (row) => row.ip_address }, { label: 'Waktu', value: (row) => el('span', { class: 'num' }, fmt.time(row.created_at)) }],
    empty: ['Belum ada aktivitas'],
  });
  return [pageHead('Log aktivitas', 'Catatan ini tidak bisa diubah dari aplikasi.'), list.node];
}
