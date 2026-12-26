import { api } from '../core/api.js';
import { avatar, el, fmt } from '../core/dom.js';
import { badge, button, confirmAction, pageHead, secretDialog, toast } from '../core/ui.js';
import { formDialog } from '../core/form.js';
import { dataTable, remote } from '../core/table.js';

const ROLES = [['admin', 'Administrator'], ['dosen', 'Dosen'], ['mahasiswa', 'Mahasiswa']];
const roleName = Object.fromEntries(ROLES);

export default async function users() {
  const person = [{ name: 'full_name', label: 'Nama lengkap', required: true, maxlength: 120 }, { name: 'email', label: 'Email', type: 'email' }];
  const list = dataTable({
    source: remote('/users'), searchLabel: 'Cari nama atau email', filters: [{ name: 'role', label: 'Semua peran', options: ROLES }],
    columns: [{ label: 'Nama', sort: 'full_name', lead: true, value: (row) => el('div', { class: 'person' }, avatar({ name: row.full_name, photo: row.photo }), el('div', {}, el('strong', {}, row.full_name))) }, { label: 'Nama pengguna', sort: 'username', value: (row) => row.username }, { label: 'Peran', value: (row) => roleName[row.role] },
      { label: 'Status', value: (row) => badge(row.is_enabled ? 'aktif' : 'nonaktif') }, { label: 'Login terakhir', sort: 'last_login_at', value: (row) => (row.last_login_at ? fmt.time(row.last_login_at) : 'Belum pernah') }],
    actions: (row) => [
      button('Reset kata sandi', { kind: 'quiet', slim: true, 'aria-label': `Reset kata sandi ${row.full_name}`, onclick: () => confirmAction('Reset kata sandi', `Kata sandi ${row.full_name} akan diganti dan semua sesinya berakhir.`, 'Reset kata sandi', async () => { const result = await api.post(`/users/${row.id}/reset-password`); secretDialog(result.username, result.temporary_password); }, 'primary') }),
      button('Ubah', { kind: 'quiet', slim: true, 'aria-label': `Ubah ${row.full_name}`, onclick: () => formDialog('Ubah pengguna', [...person, { name: 'role', label: 'Peran', type: 'select', required: true, options: ROLES }, { name: 'is_enabled', label: 'Akun aktif', type: 'checkbox' }], row, async (data) => { await api.put(`/users/${row.id}`, data); list.refresh(); }) }),
      button('Hapus', { kind: 'quiet', slim: true, 'aria-label': `Hapus ${row.full_name}`, onclick: () => confirmAction('Hapus pengguna', `Akun ${row.full_name} akan dihapus. Data akademiknya tetap ada.`, 'Hapus pengguna', async () => { await api.remove(`/users/${row.id}`); toast('Pengguna dihapus.'); list.refresh(); }) })],
  });
  const add = button('Tambah administrator', { kind: 'primary', iconName: 'plus', onclick: () => formDialog('Tambah administrator', [{ name: 'username', label: 'Nama pengguna', required: true, maxlength: 50 }, ...person], {}, async (data) => { const result = await api.post('/users', data); list.refresh(); secretDialog(result.username, result.temporary_password); }, { label: 'Tambah administrator', success: null }) });
  return [pageHead('Pengguna', 'Buat akun dosen dan mahasiswa dari halaman datanya masing-masing.', add), list.node];
}
