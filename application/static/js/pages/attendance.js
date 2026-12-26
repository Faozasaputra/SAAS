import { api } from '../core/api.js';
import { el, isStudent, person } from '../core/dom.js';
import { pageHead, presence, tabs } from '../core/ui.js';
import { dataTable, local } from '../core/table.js';
import { rosterTab } from '../features/roster.js';

const ZONE_OPTIONS = [['kurang', 'Di bawah batas'], ['mendekati', 'Mendekati batas'], ['aman', 'Memenuhi batas']];

async function recap() {
  const rows = await api.get('/attendance');
  const classes = [...new Map(rows.map((row) => [row.class_id, row.class_label]))].sort((a, b) => a[1].localeCompare(b[1]));
  return dataTable({
    source: (params) => local(async () => rows.filter((row) => (!params.class_id || row.class_id === Number(params.class_id)) && (!params.zone || row.zone === params.zone)), ['name', 'nim', 'class_label'])(params),
    searchLabel: isStudent ? 'Cari kelas' : 'Cari nama, NIM, atau kelas',
    filters: isStudent ? [] : [{ name: 'class_id', label: 'Semua kelas', options: classes }, { name: 'zone', label: 'Semua kondisi', options: ZONE_OPTIONS }],
    columns: [!isStudent && { label: 'Nama', lead: true, value: (row) => person(row) },
      { label: 'Kelas', lead: isStudent, value: (row) => el('a', { href: `/kelas/${row.class_id}#kehadiran` }, row.class_label) },
      { label: 'Pertemuan', num: true, value: (row) => row.held }, { label: 'Hadir', num: true, value: (row) => row.present }, { label: 'Izin', num: true, value: (row) => row.izin }, { label: 'Sakit', num: true, value: (row) => row.sakit }, { label: 'Alpa', num: true, value: (row) => row.alpa },
      { label: 'Kehadiran', num: true, value: (row) => presence(row) }].filter(Boolean),
    empty: ['Belum ada peserta kelas di semester aktif'],
  }).node;
}

export default async function attendance() {
  const note = 'Kehadiran = jumlah hadir dibagi pertemuan yang sudah berlangsung. Pertemuan mendatang dan yang batal tidak dihitung.';
  if (isStudent) return [pageHead('Presensi', note), await recap()];
  return [pageHead('Presensi', note), tabs([{ key: 'daftar', label: 'Daftar hadir', render: rosterTab }, { key: 'rekap', label: 'Rekap kehadiran', render: recap }])];
}
