import { isStudent } from '../core/dom.js';
import { act, button, pageHead } from '../core/ui.js';
import { assignmentDialog, assignmentTable, pickClass } from '../features/assignments.js';

export default async function assignments() {
  const wanted = new URLSearchParams(location.search);
  const list = assignmentTable({ initial: wanted.has('periksa') ? { todo: 'true' } : wanted.has('selesai') ? { todo: 'false' } : {} });
  if (isStudent) return [pageHead('Tugas', 'Diurutkan dari batas waktu terdekat.'), list.node];
  const create = () => pickClass('Pilih kelas untuk tugas baru', (klass) => assignmentDialog(klass, null, list.refresh));
  if (wanted.has('buat')) { history.replaceState(null, '', '/tugas'); create(); }
  return [pageHead('Tugas', 'Setiap tugas menempel pada satu pertemuan. Bobotnya masuk ke komponen penilaian kelas.', button('Buat tugas', { kind: 'primary', iconName: 'plus', onclick: (event) => act(event.currentTarget, create) })), list.node];
}
