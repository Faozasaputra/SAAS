// Halaman daftar standar: tabel, tambah, ubah, dan hapus.
import { api } from './api.js';
import { button, confirmAction, toast } from './ui.js';
import { formDialog } from './form.js';
import { dataTable, remote } from './table.js';

export function resource({ path, noun, fields, name, table, editable = true, extra }) {
  const fieldsOf = async (row) => (typeof fields === 'function' ? fields(row) : fields);
  const list = dataTable({
    ...table,
    source: table.source ?? remote(path),
    actions: editable && ((row) => [
      ...(extra?.(row, () => list.refresh()) ?? []),
      button('Ubah', { kind: 'quiet', slim: true, 'aria-label': `Ubah ${name(row)}`, onclick: () => edit(row) }),
      button('Hapus', { kind: 'quiet', slim: true, 'aria-label': `Hapus ${name(row)}`, onclick: () => confirmAction(`Hapus ${noun}`, `${name(row)} akan dihapus permanen. Lanjutkan?`, `Hapus ${noun}`, async () => {
        await api.remove(`${path}/${row.id}`);
        toast(`${name(row)} dihapus.`);
        list.refresh();
      }) }),
    ]),
  });
  const save = (row) => async (data) => { await (row ? api.put(`${path}/${row.id}`, data) : api.post(path, data)); list.refresh(); };
  const edit = async (row) => formDialog(`Ubah ${noun}`, await fieldsOf(row), row, save(row), { success: `Data ${noun} disimpan.` });
  const add = button(`Tambah ${noun}`, { kind: 'primary', iconName: 'plus', onclick: async () => formDialog(`Tambah ${noun}`, await fieldsOf(), {}, save(), { label: `Tambah ${noun}`, success: `Data ${noun} ditambahkan.` }) });
  return { ...list, add };
}
