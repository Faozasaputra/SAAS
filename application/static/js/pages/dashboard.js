// Memilih susunan dashboard sesuai peran. Bagian yang dipakai bersama ada di dashboards/shared.js.
import { api } from '../core/api.js';
import { user } from '../core/dom.js';

const VIEWS = { admin: () => import('../dashboards/admin.js'), dosen: () => import('../dashboards/lecturer.js'), mahasiswa: () => import('../dashboards/student.js') };

export default async function dashboard() {
  const [data, view] = await Promise.all([api.get('/dashboard'), VIEWS[user.role]()]);
  document.title = `Dashboard | ${document.title.split(' | ').pop()}`;
  return view.default(data);
}
