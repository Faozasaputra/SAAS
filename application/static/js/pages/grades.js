import { api } from '../core/api.js';
import { el, fmt, isStudent, person } from '../core/dom.js';
import { pageHead, passBadge } from '../core/ui.js';
import { dataTable, local } from '../core/table.js';

export default async function grades() {
  const { data: rows, meta: { components } } = await api.page('/grades');
  const classes = [...new Map(rows.map((row) => [row.class_id, row.class_label]))];
  const source = local(async () => rows, ['name', 'nim', 'class_label']);
  const breakdown = (row) => components[row.class_id].map((part) => `${part.name} ${row.scores[part.id] === null ? 'belum ada' : fmt.number(row.scores[part.id])}`).join(', ');
  const list = dataTable({
    source: (params) => (params.class_id ? local(async () => rows.filter((row) => row.class_id === Number(params.class_id)), ['name', 'nim'])(params) : source(params)),
    searchLabel: isStudent ? 'Cari kelas' : 'Cari nama, NIM, atau kelas', filters: isStudent ? [] : [{ name: 'class_id', label: 'Semua kelas', options: classes }],
    columns: [!isStudent && { label: 'Nama', lead: true, value: (row) => person(row) },
      { label: 'Kelas', lead: isStudent, value: (row) => el('a', { href: `/kelas/${row.class_id}#nilai` }, row.class_label) },
      { label: 'Nilai komponen', wide: true, value: (row) => el('span', { class: 'small' }, breakdown(row)) },
      { label: 'Nilai akhir', num: true, value: (row) => el('strong', {}, fmt.number(row.final_score)) }, { label: 'Huruf', value: (row) => row.letter }, { label: 'Status', value: passBadge }].filter(Boolean),
    empty: ['Belum ada nilai di semester aktif'],
  });
  return [pageHead('Nilai', isStudent ? 'Nilai akhir muncul setelah semua komponen dinilai.' : 'Setiap kelas memiliki komposisi nilainya sendiri. Buka kelas untuk mengisi nilai atau mengatur komposisi.'), list.node];
}
