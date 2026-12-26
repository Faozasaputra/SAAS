// Memotong foto sebelum diunggah: geser dengan kursor atau tombol panah, perbesar dengan penggeser.
import { api } from '../core/api.js';
import { el } from '../core/dom.js';
import { act, button, modal, toast } from '../core/ui.js';

const SIDE = 512, MAX_BYTES = 12 * 1024 * 1024;

export async function photoDialog(file, done) {
  if (!['image/jpeg', 'image/png'].includes(file.type)) { toast('Gunakan foto JPG, JPEG, atau PNG.', 'bad'); return; }
  if (file.size > MAX_BYTES) { toast('Ukuran foto asli maksimal 12 MB.', 'bad'); return; }
  let image;
  try { image = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { toast('Berkas ini bukan foto yang valid.', 'bad'); return; }
  if (Math.min(image.width, image.height) < 96) { toast('Foto terlalu kecil. Sisi terpendek minimal 96 piksel.', 'bad'); return; }

  const canvas = el('canvas', { class: 'cropper', tabindex: '0', role: 'img', 'aria-label': 'Pratinjau foto. Geser dengan tombol panah.' });
  canvas.width = canvas.height = SIDE;
  const pen = canvas.getContext('2d'), view = { zoom: 1, x: 0, y: 0 };
  const draw = () => {
    const scale = SIDE / Math.min(image.width, image.height) * view.zoom, width = image.width * scale, height = image.height * scale;
    // Foto selalu menutupi seluruh bidang sehingga tidak ada tepi kosong.
    const limit = [(width - SIDE) / 2, (height - SIDE) / 2];
    view.x = Math.max(-limit[0], Math.min(limit[0], view.x));
    view.y = Math.max(-limit[1], Math.min(limit[1], view.y));
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, SIDE, SIDE);
    pen.drawImage(image, (SIDE - width) / 2 + view.x, (SIDE - height) / 2 + view.y, width, height);
  };
  canvas.addEventListener('pointerdown', (event) => canvas.setPointerCapture(event.pointerId));
  canvas.addEventListener('pointermove', (event) => {
    if (!canvas.hasPointerCapture(event.pointerId)) return;
    const ratio = SIDE / canvas.clientWidth;
    view.x += event.movementX * ratio;
    view.y += event.movementY * ratio;
    draw();
  });
  canvas.addEventListener('keydown', (event) => {
    const move = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[event.key];
    if (move) { event.preventDefault(); view.x += move[0]; view.y += move[1]; draw(); }
  });
  const zoom = el('input', { type: 'range', min: '1', max: '3', step: '0.02', value: '1', id: 'perbesar', oninput: () => { view.zoom = Number(zoom.value); draw(); } });
  const save = button('Simpan foto', { kind: 'primary', onclick: async () => {
    const blob = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/jpeg', 0.9); });
    const form = new FormData();
    form.append('file', blob, 'foto.jpg');
    const result = await act(save, () => api.put('/profile/photo', form), 'Foto profil disimpan.');
    if (result) { dialog.close(); done(result.photo); }
  } });
  draw();
  const dialog = modal('Sesuaikan foto', [canvas, el('div', { class: 'field' }, el('label', { for: 'perbesar' }, 'Perbesar'), zoom), el('p', { class: 'small muted' }, 'Geser foto untuk mengatur posisinya.'), el('footer', {}, button('Batal', { onclick: () => dialog.close() }), save)]);
}
