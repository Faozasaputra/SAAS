import { api, query } from './api.js';
import { debounce, el } from './dom.js';
import { button, errorState, state } from './ui.js';

// Sumber data dari endpoint yang mendukung paginasi di server.
export const remote = (path, fixed = {}) => (params) => api.page(`${path}${query({ ...fixed, ...params })}`);

// Sumber data dari array yang sudah lengkap, dicari dan dibagi per halaman di browser.
export const local = (load, keys) => {
  let rows;
  return async ({ page, per_page, q }) => {
    rows ??= await load();
    const found = q ? rows.filter((row) => keys.some((key) => String(row[key] ?? '').toLowerCase().includes(q.toLowerCase()))) : rows;
    return { data: found.slice((page - 1) * per_page, page * per_page), meta: { page, per_page, total: found.length, pages: Math.max(1, Math.ceil(found.length / per_page)) } };
  };
};

/*
 columns: { label, value(row), sort, num, lead, wide }
 filters: { name, label, options: [[nilai, teks]] }
*/
export function dataTable({ source, columns, filters = [], actions, searchLabel, empty, perPage = 20, initial = {} }) {
  const params = { page: 1, per_page: perPage, q: '', ...initial };
  const body = el('tbody');
  const pager = el('div', { class: 'pager' });
  const message = el('div');
  const heads = columns.map((column) => {
    if (!column.sort) return el('th', { class: column.num ? 'num' : '', scope: 'col' }, column.label);
    const arrow = el('span', { 'aria-hidden': 'true' }, '');
    const control = el('button', { type: 'button', 'aria-pressed': 'false', onclick: () => { params.sort = params.sort === column.sort ? `-${column.sort}` : column.sort; params.page = 1; refresh(); } }, column.label, arrow);
    control.paint = () => {
      const active = params.sort?.replace('-', '') === column.sort;
      control.setAttribute('aria-pressed', String(active));
      arrow.textContent = active ? (params.sort.startsWith('-') ? '↓' : '↑') : '';
    };
    return el('th', { class: column.num ? 'num' : '', scope: 'col' }, control);
  });
  const table = el('table', { class: 'cards' }, el('thead', {}, el('tr', {}, heads, actions && el('th', {}, el('span', { class: 'sr-only' }, 'Tindakan')))), body);
  const wrap = el('div', { class: 'table-wrap' }, table);

  const search = debounce((value) => { params.q = value; params.page = 1; refresh(); });
  const toolbar = (searchLabel || filters.length > 0) && el('div', { class: 'toolbar' },
    searchLabel && el('input', { type: 'search', placeholder: searchLabel, 'aria-label': searchLabel, value: params.q, oninput: (event) => search(event.target.value.trim()) }),
    filters.map((filter) => el('select', { 'aria-label': filter.label, onchange: (event) => { params[filter.name] = event.target.value; params.page = 1; refresh(); } },
      el('option', { value: '' }, filter.label), filter.options.map(([key, label]) => el('option', { value: String(key), selected: String(params[filter.name] ?? '') === String(key) }, label)))));

  let ticket = 0;
  async function refresh() {
    const mine = ++ticket;
    heads.forEach((head) => head.firstElementChild?.paint?.());
    table.setAttribute('aria-busy', 'true');
    if (!body.children.length) {
      message.replaceChildren();
      body.replaceChildren(...Array.from({ length: 6 }, () => el('tr', {}, columns.map(() => el('td', {}, el('div', { class: 'skeleton' }))))));
    }
    try {
      const { data, meta } = await source({ ...params });
      if (mine !== ticket) return;
      if (!data.length && meta.page > 1 && meta.total) { params.page = meta.pages; refresh(); return; }
      body.replaceChildren(...data.map((row) => el('tr', {},
        columns.map((column) => el('td', { class: [column.num && 'num', column.lead && 'cell-lead', column.wide && 'cell-wide'].filter(Boolean).join(' '), 'data-label': column.label }, column.value(row) ?? '-')),
        actions && el('td', { class: 'cell-actions-td' }, el('div', { class: 'cell-actions' }, actions(row))))));
      const filtered = params.q || filters.some((filter) => params[filter.name]);
      message.replaceChildren(...(data.length ? [] : [filtered ? state('Tidak ada yang cocok', 'Ubah kata kunci atau filter Anda.') : state(...(empty ?? ['Belum ada data']))]));
      wrap.hidden = !data.length;
      const from = (meta.page - 1) * meta.per_page + 1;
      const go = (step) => () => { params.page += step; refresh(); };
      pager.replaceChildren(el('span', {}, meta.total ? `${from} sampai ${from + data.length - 1} dari ${meta.total}` : ''),
        el('div', { class: 'actions' }, button('Sebelumnya', { slim: true, onclick: go(-1), disabled: meta.page <= 1 }), button('Berikutnya', { slim: true, onclick: go(1), disabled: meta.page >= meta.pages })));
      pager.hidden = !data.length;
    } catch (error) {
      if (mine !== ticket) return;
      body.replaceChildren();
      wrap.hidden = pager.hidden = true;
      message.replaceChildren(errorState(error, refresh));
    } finally { table.removeAttribute('aria-busy'); }
  }
  refresh();
  const node = el('section', { class: 'card' }, toolbar, wrap, message, pager);
  return { node, refresh, params };
}
