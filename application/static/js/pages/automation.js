import { api } from '../core/api.js';
import { el, fmt } from '../core/dom.js';
import { act, badge, button, facts, fail, modal, pageHead, state, tabs, toast } from '../core/ui.js';
import { formDialog } from '../core/form.js';
import { dataTable, remote } from '../core/table.js';
import { workerBanner } from '../dashboards/admin.js';
import { dropZone, problems, reportButtons } from '../features/files.js';

const TRIGGER = { schedule: 'Jadwal', manual: 'Manual', retry: 'Percobaan ulang', catchup: 'Susulan' };
const runBadge = (value) => badge(value, value === 'failed' ? 'Gagal' : undefined);

export default async function automation() {
  const banner = el('div'), jobs = el('ul', { class: 'card jobs' });
  const runs = dataTable({
    source: remote('/automation/runs'), perPage: 10,
    filters: [{ name: 'status', label: 'Semua status', options: [['success', 'Berhasil'], ['failed', 'Gagal'], ['running', 'Berjalan'], ['queued', 'Menunggu worker']] }],
    columns: [{ label: 'Job', lead: true, value: (row) => el('strong', {}, row.job_name) }, { label: 'Status', value: (row) => runBadge(row.status) }, { label: 'Pemicu', value: (row) => TRIGGER[row.trigger] }, { label: 'Percobaan', num: true, value: (row) => row.attempt },
      { label: 'Mulai', value: (row) => fmt.time(row.started_at) }, { label: 'Durasi', num: true, value: (row) => (row.duration_ms === null ? '-' : `${fmt.number(row.duration_ms)} ms`) }],
    actions: (row) => [button('Hasil', { kind: 'quiet', slim: true, 'aria-label': `Hasil ${row.job_name}`, onclick: () => modal(row.job_name, [facts([['Status', runBadge(row.status)], ['Selesai', fmt.time(row.finished_at)], ['Diminta oleh', row.requested_by ?? 'Sistem']]), el('p', { class: row.error ? 'notice bad' : 'notice' }, row.error ?? row.summary ?? 'Belum ada hasil.')]) })],
    empty: ['Belum ada eksekusi', 'Riwayat muncul setelah worker berjalan.'],
  });
  async function refresh() {
    const { worker, jobs: list } = await api.get('/automation');
    banner.replaceChildren(workerBanner(worker), ...(worker.online ? [] : [el('p', { class: 'small muted' }, 'Jalankan scripts\\start-worker.ps1, atau pasang otomatis dengan scripts\\install-tasks.ps1.')]));
    jobs.replaceChildren(...(list.length ? list.map((job) => el('li', {},
      el('div', {}, el('h2', {}, job.name), el('p', { class: 'small muted' }, job.description), el('p', { class: 'small' }, job.is_enabled ? `${job.schedule_type === 'daily' ? `Setiap hari pukul ${job.run_time}` : `Setiap ${job.interval_minutes} menit`}${worker.online && job.next_run_at ? `. Berikutnya ${fmt.time(job.next_run_at)}` : ''}` : 'Jadwal dimatikan')),
      el('div', { class: 'actions' }, button('Ubah jadwal', { kind: 'quiet', slim: true, 'aria-label': `Ubah jadwal ${job.name}`, onclick: () => edit(job) }),
        button('Jalankan sekarang', { slim: true, 'aria-label': `Jalankan ${job.name}`, onclick: async (event) => { if (await act(event.currentTarget, () => api.post(`/automation/jobs/${job.id}/run`), worker.online ? 'Permintaan dikirim ke worker.' : 'Permintaan masuk antrean. Job berjalan setelah worker aktif.')) { runs.refresh(); setTimeout(runs.refresh, 7000); } } }))))
      : [state('Jadwal belum dibuat', 'Jalankan perintah flask init-data.')]));
  }
  const edit = (job) => formDialog(`Jadwal ${job.name}`, [
    job.schedule_type === 'daily' ? { name: 'run_time', label: 'Jam (WIB)', type: 'time', required: true } : { name: 'interval_minutes', label: 'Interval (menit)', type: 'number', min: 1, max: 1440, required: true },
    { name: 'max_retries', label: 'Percobaan ulang maksimal', type: 'number', min: 0, max: 10, required: true }, { name: 'retry_delay_seconds', label: 'Jeda percobaan ulang (detik)', type: 'number', min: 5, max: 3600, required: true },
    { name: 'is_enabled', label: 'Jadwal aktif', type: 'checkbox' }], job, async (data) => { await api.put(`/automation/jobs/${job.id}`, data); await refresh(); }, { success: 'Jadwal disimpan. Worker membacanya dalam 10 detik.' });
  await refresh();
  return [pageHead('Otomatisasi', 'Job dijalankan oleh worker yang terpisah dari web.'), banner, el('br'),
    tabs([{ key: 'jadwal', label: 'Jadwal', render: () => jobs }, { key: 'berkas', label: 'Berkas nilai dan presensi', render: files }, { key: 'riwayat', label: 'Riwayat eksekusi', render: () => runs.node }])];
}

/* Berkas yang diunggah di sini masuk ke folder yang sama dengan yang dipantau worker. */
function files() {
  const info = el('p', { class: 'small muted' }), load = remote('/automation/files');
  const list = dataTable({
    source: async (params) => {
      const result = await load(params);
      info.replaceChildren('Folder masuk di server: ', el('code', {}, result.meta.folder), result.meta.waiting.length ? ` Menunggu worker: ${result.meta.waiting.join(', ')}.` : ' Tidak ada berkas yang menunggu.');
      return result;
    },
    columns: [{ label: 'Berkas', lead: true, value: (row) => el('div', {}, el('strong', {}, row.filename), el('div', { class: 'small muted' }, `${row.kind === 'nilai' ? 'Nilai' : 'Presensi'}, ${row.class_label ?? 'beberapa kelas'}, ${row.source === 'folder' ? 'dibaca worker' : `diunggah ${row.user ?? ''}`}`)) },
      { label: 'Status', value: (row) => badge(row.status) }, { label: 'Baris', num: true, value: (row) => `${row.valid_rows} dari ${row.total_rows}` }, { label: 'Waktu', value: (row) => fmt.time(row.created_at) }],
    actions: (row) => [row.errors.length > 0 && button(`${row.errors.length} catatan`, { kind: 'quiet', slim: true, 'aria-label': `Catatan ${row.filename}`, onclick: () => modal(row.filename, problems(row.errors)) }), ...(row.report ? reportButtons(row) : [])],
    empty: ['Belum ada berkas', 'Unggah berkas nilai atau presensi, atau letakkan langsung di folder masuk.'],
  });
  const send = async (file) => {
    const form = new FormData();
    form.append('file', file);
    try {
      const result = await api.post('/automation/files', form);
      toast(`${result.filename} berisi ${result.rows} baris. Worker memprosesnya dalam beberapa detik.`);
      [500, 8000, 16000].forEach((wait) => setTimeout(() => list.node.isConnected && list.refresh(), wait));
    } catch (error) { fail(error); }
  };
  return el('div', { class: 'stack' }, el('section', { class: 'card pad stack' }, dropZone({ accept: '.xlsx,.csv', hint: 'Excel atau CSV. Nilai: Kode MK, Kelas, NIM, lalu kolom komponen seperti Tugas, UTS, UAS. Presensi: Kode MK, Kelas, NIM, Pertemuan, Status.', onFile: send }), info), list.node);
}
