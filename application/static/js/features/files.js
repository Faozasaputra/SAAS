// Unggah berkas nilai atau presensi dalam dua langkah: periksa, lalu simpan.
import { api, download } from '../core/api.js';
import { el } from '../core/dom.js';
import { act, button, exportButtons, modal } from '../core/ui.js';

export function dropZone({ accept, hint, onFile }) {
  const input = el('input', { type: 'file', accept, class: 'sr-only', 'aria-label': 'Pilih berkas', onchange: () => { if (input.files[0]) onFile(input.files[0]); input.value = ''; } });
  const zone = el('div', { class: 'drop' }, el('p', {}, 'Tarik berkas ke sini atau pilih dari perangkat Anda.'), button('Pilih berkas', { iconName: 'upload', onclick: () => input.click() }), input, el('p', { class: 'small muted' }, hint));
  for (const [kind, over] of [['dragover', true], ['dragleave', false], ['drop', false]]) zone.addEventListener(kind, (event) => { event.preventDefault(); zone.classList.toggle('over', over); });
  zone.addEventListener('drop', (event) => { if (event.dataTransfer.files[0]) onFile(event.dataTransfer.files[0]); });
  return zone;
}

export const problems = (errors) => el('ul', { class: 'feed small' }, errors.slice(0, 30).map((error) => el('li', {}, el('strong', {}, error.row ? `Baris ${error.row}` : 'Berkas'), el('span', { class: 'grow' }, `${error.nim ? `${error.nim}. ` : ''}${Object.values(error.fields).join(' ')}`))));
export const reportButtons = (row) => exportButtons((format) => `/imports/${row.id}/report?format=${format}`, 'Laporan diunduh.').map((node, index) => { node.lastChild.textContent = index ? 'Excel' : 'PDF'; return node; });

const TEXT = {
  nilai: ['nilai', 'Kolom NIM dan nama komponen, misalnya Tugas, UTS, UAS. Sel kosong berarti belum dinilai.'],
  presensi: ['presensi', 'Kolom NIM, Pertemuan, dan Status. Isi status dengan hadir, izin, sakit, atau alpa.'],
};

export function importDialog(kind, klass, done) {
  const [noun, hint] = TEXT[kind], result = el('div', { class: 'stack' });
  const check = async (file) => {
    const form = new FormData();
    form.append('file', file);
    result.replaceChildren(el('p', { class: 'notice' }, `Memeriksa ${file.name}`));
    try { show(await api.post(`/imports/${kind}/${klass.id}`, form)); } catch (error) { result.replaceChildren(el('p', { class: 'notice bad', role: 'alert' }, Object.values(error.fields ?? {})[0] ?? error.message)); }
  };
  const show = (report) => {
    const save = button(`Simpan ${report.valid_rows} baris`, { kind: 'primary', onclick: async () => {
      const saved = await act(save, () => api.post(`/imports/${report.id}/commit`));
      if (!saved) return;
      done();
      result.replaceChildren(el('p', { class: 'notice good', role: 'status' }, kind === 'nilai' ? `${saved.changed} nilai tersimpan dan nilai akhir sudah dihitung. Laporan siap diunduh.` : `${saved.changed} presensi tersimpan dan batas kehadiran sudah diperiksa. Laporan siap diunduh.`), el('div', { class: 'actions' }, reportButtons(saved)));
    } });
    result.replaceChildren(el('p', { class: `notice ${report.errors.length ? 'warn' : 'good'}` }, `${report.valid_rows} dari ${report.total_rows} baris siap disimpan.${report.errors.length ? ` ${report.errors.length} catatan di bawah ini.` : ''}`),
      report.errors.length ? problems(report.errors) : '', report.valid_rows ? el('footer', {}, save) : '');
  };
  modal(`Isi ${noun} dari berkas`, [el('p', {}, `Unduh berkas isian yang sudah berisi peserta ${klass.label}, lengkapi, lalu unggah kembali.`),
    el('div', {}, button('Unduh berkas isian', { slim: true, iconName: 'download', onclick: (event) => act(event.currentTarget, () => download(`/imports/template/${kind}/${klass.id}`)) })),
    dropZone({ accept: '.xlsx,.csv', hint: `Excel atau CSV, maksimal 5 MB. ${hint}`, onFile: check }), result]);
}
