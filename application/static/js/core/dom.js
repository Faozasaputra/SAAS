// Pembuat elemen. Teks selalu masuk sebagai text node sehingga aman dari XSS.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'class') node.className = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key === 'width%') node.style.width = `${value}%`;  // Lewat CSSOM karena CSP melarang atribut style.
    else if (key === 'left%') node.style.left = `${value}%`;
    else if (key in node && typeof value !== 'string') node[key] = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}

export const user = JSON.parse(document.body.dataset.user ?? '{}');
export const isAdmin = user.role === 'admin';
export const isLecturer = user.role === 'dosen';
export const isStudent = user.role === 'mahasiswa';

// Foto profil, atau inisial bila belum ada foto. Nama sudah tertulis di sebelahnya, jadi foto tidak dibacakan ulang.
export function avatar({ name, photo }, large = false) {
  const initials = () => name.split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase();
  const box = el('span', { class: `avatar ${large ? 'large' : ''}`, 'aria-hidden': 'true' }, photo ? el('img', { src: photo, alt: '', loading: 'lazy', onerror: () => box.replaceChildren(initials()) }) : initials());
  return box;
}
export const person = (row, detail, href) => el('div', { class: 'person' }, avatar(row), el('div', {}, href ? el('a', { href }, row.name) : el('strong', {}, row.name), el('div', { class: 'small muted' }, detail ?? row.nim)));

const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const single = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
export const fmt = {
  number: (value) => (value === null || value === undefined ? '-' : number.format(value)),
  // Satu-satunya tempat persentase dibulatkan di browser. Server mengirim nilai tanpa pembulatan.
  percent: (value) => (value === null || value === undefined ? '-' : `${single.format(value)}%`),
  date: (value) => (value ? new Date(`${value.slice(0, 10)}T00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '-'),
  day: (value) => (value ? new Date(`${value.slice(0, 10)}T00:00`).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' }) : '-'),
  time: (value) => (value ? new Date(value).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '-'),
};

export function debounce(run, wait = 300) {
  let timer;
  return (...args) => { clearTimeout(timer); timer = setTimeout(() => run(...args), wait); };
}
