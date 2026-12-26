import { api } from '../core/api.js';
import { el, fmt, isAdmin, isStudent } from '../core/dom.js';
import { badge, pageHead, tabs } from '../core/ui.js';
import { resource } from '../core/resource.js';

const everything = async (path) => {
  const rows = [];
  for (let page = 1, pages = 1; page <= pages; page += 1) {
    const { data, meta } = await api.page(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
    rows.push(...data);
    pages = meta.pages;
  }
  return rows;
};

export default async function classes() {
  // Akses cepat di dashboard dosen membuka tab tertentu setelah kelas dipilih.
  const wanted = new URLSearchParams(location.search).get('buka'), target = ['pertemuan', 'nilai', 'tugas'].includes(wanted) ? `#${wanted}` : '';
  const semesters = await everything('/semesters');
  const active = semesters.find((item) => item.is_active);
  const classList = () => {
    const list = resource({
      path: '/classes', noun: 'kelas', name: (row) => row.label, editable: isAdmin,
      fields: async (row) => {
        const [courses, lecturers] = await Promise.all([everything('/courses'), everything('/lecturers')]);
        return [
          { name: 'course_id', label: 'Mata kuliah', type: 'select', required: true, full: true, options: courses.filter((item) => item.is_active || item.id === row?.course_id).map((item) => [item.id, `${item.code} ${item.name}`]) },
          { name: 'semester_id', label: 'Semester', type: 'select', required: true, value: active?.id, options: semesters.map((item) => [item.id, item.name]) },
          { name: 'lecturer_id', label: 'Dosen pengampu', type: 'select', required: true, options: lecturers.filter((item) => item.status === 'aktif' || item.id === row?.lecturer_id).map((item) => [item.id, item.name]) },
          { name: 'code', label: 'Kode kelas', required: true, maxlength: 10, value: 'A' }, { name: 'capacity', label: 'Kapasitas', type: 'number', min: 1, max: 500, required: true, value: 40 },
          { name: 'schedule', label: 'Jadwal', maxlength: 60 }, { name: 'room', label: 'Ruang', maxlength: 40 }];
      },
      table: {
        initial: { semester_id: active?.id ?? '' }, searchLabel: 'Cari mata kuliah atau dosen',
        filters: [{ name: 'semester_id', label: 'Semua semester', options: semesters.map((item) => [item.id, item.name]) }],
        columns: [{ label: 'Kelas', sort: 'course', lead: true, value: (row) => el('a', { href: `/kelas/${row.id}${target}` }, row.label) }, { label: 'Dosen', sort: 'lecturer', value: (row) => row.lecturer_name },
          { label: 'Jadwal', value: (row) => [row.schedule, row.room].filter(Boolean).join(', ') || '-' }, { label: 'SKS', num: true, value: (row) => row.credits },
          { label: 'Peserta', num: true, value: (row) => `${row.members} / ${row.capacity}` }],
        empty: isStudent ? ['Anda belum terdaftar di kelas mana pun', 'Hubungi bagian akademik bila ini tidak sesuai.'] : ['Belum ada kelas'],
      },
    });
    return el('div', { class: 'stack' }, isAdmin && el('div', { class: 'actions' }, list.add), list.node);
  };
  if (!isAdmin) return [pageHead('Kelas', isStudent ? 'Kelas yang Anda ikuti.' : target ? `Pilih kelas untuk membuka ${wanted}.` : 'Kelas yang Anda ampu.'), classList()];
  const semesterList = () => {
    const list = resource({
      path: '/semesters', noun: 'semester', name: (row) => row.name,
      fields: [{ name: 'code', label: 'Kode', required: true, maxlength: 10 }, { name: 'name', label: 'Nama semester', required: true, maxlength: 60 },
        { name: 'start_date', label: 'Tanggal mulai', type: 'date', required: true }, { name: 'end_date', label: 'Tanggal selesai', type: 'date', required: true },
        { name: 'is_active', label: 'Jadikan semester aktif', type: 'checkbox' }],
      table: { columns: [{ label: 'Semester', lead: true, value: (row) => el('strong', {}, row.name) }, { label: 'Kode', sort: 'code', value: (row) => row.code }, { label: 'Mulai', sort: 'start_date', value: (row) => fmt.date(row.start_date) },
        { label: 'Selesai', value: (row) => fmt.date(row.end_date) }, { label: 'Status', value: (row) => badge(row.is_active ? 'aktif' : 'nonaktif', row.is_active ? 'Aktif' : 'Tidak aktif') }], empty: ['Belum ada semester'] },
    });
    return el('div', { class: 'stack' }, el('div', { class: 'actions' }, list.add), list.node);
  };
  return [pageHead('Kelas', 'Dashboard, alert, dan laporan mengikuti semester aktif.'), tabs([{ key: 'kelas', label: 'Daftar kelas', render: classList }, { key: 'semester', label: 'Semester', render: semesterList }])];
}
