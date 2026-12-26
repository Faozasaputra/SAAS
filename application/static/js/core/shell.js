import { api, query } from './api.js';
import { debounce, el } from './dom.js';

export function popover(trigger, panel, onOpen) {
  const set = (open) => {
    if (open === !panel.hidden) return;
    panel.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
    if (open) onOpen?.();
  };
  trigger.addEventListener('click', () => set(panel.hidden));
  document.addEventListener('pointerdown', (event) => { if (!panel.contains(event.target) && !trigger.contains(event.target)) set(false); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !panel.hidden) { set(false); trigger.focus(); } });
}

function navigation() {
  const toggle = document.querySelector('[data-open-nav]');
  const set = (open) => {
    document.body.classList.toggle('nav-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    if (open) document.querySelector('.nav a[aria-current], .nav a').focus(); else toggle.focus();
  };
  toggle.addEventListener('click', () => set(true));
  document.querySelector('[data-close-nav]').addEventListener('click', () => set(false));
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && document.body.classList.contains('nav-open')) set(false); });
}

function search() {
  const input = document.getElementById('global-search');
  const panel = document.getElementById('search-results');
  const has = (url) => document.querySelector(`.nav a[href="${url}"]`);
  const sources = [
    { path: '/classes', url: (row) => `/kelas/${row.id}`, text: (row) => [row.label, `Kelas, ${row.lecturer_name}`], on: has('/kelas') },
    { path: '/students', url: (row) => `/mahasiswa/${row.id}`, text: (row) => [row.name, `Mahasiswa ${row.nim}`], on: has('/mahasiswa') },
    { path: '/lecturers', url: (row) => `/dosen/${row.id}`, text: (row) => [row.name, `Dosen ${row.nidn}`], on: has('/dosen') },
    { path: '/courses', url: () => '/mata-kuliah', text: (row) => [row.name, `Mata kuliah ${row.code}`], on: has('/mata-kuliah') },
  ].filter((source) => source.on);
  let latest = '';
  const run = debounce(async () => {
    const q = latest = input.value.trim();
    if (q.length < 2) { panel.hidden = true; return; }
    const groups = await Promise.allSettled(sources.map((source) => api.get(`${source.path}${query({ q, per_page: 4 })}`)));
    if (q !== latest) return;
    const links = groups.flatMap((group, index) => (group.status === 'fulfilled' ? group.value : []).map((row) => {
      const [title, detail] = sources[index].text(row);
      return el('a', { href: sources[index].url(row) }, el('strong', {}, title), el('span', { class: 'small muted' }, detail));
    }));
    panel.replaceChildren(...(links.length ? links : [el('p', { class: 'row muted' }, `Tidak ada hasil untuk "${q}".`)]));
    panel.hidden = false;
  }, 250);
  input.addEventListener('input', run);
  document.addEventListener('pointerdown', (event) => { if (!event.target.closest('.search')) panel.hidden = true; });
  input.closest('.search').addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { panel.hidden = true; input.focus(); }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const items = [input, ...panel.querySelectorAll('a')];
      const next = items[items.indexOf(document.activeElement) + (event.key === 'ArrowDown' ? 1 : -1)];
      if (next && !panel.hidden) { event.preventDefault(); next.focus(); }
    }
  });
}

export function startShell() {
  navigation();
  search();
  popover(document.getElementById('profile'), document.getElementById('profile-panel'));
}
