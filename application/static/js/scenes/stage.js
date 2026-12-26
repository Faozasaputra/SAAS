/* Dasar semua scene Three.js: dimuat saat terlihat, render hanya saat perlu,
   dan memakai tampilan 2D bila WebGL tidak tersedia. */
import { motion } from '../core/prefs.js';

export const reducedMotion = motion() === 'nonaktif';

export function webglAvailable() {
  try {
    const context = document.createElement('canvas').getContext('webgl2');
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(context);
  } catch { return false; }
}

export function whenVisible(container, build) {
  const fallback = () => { container.replaceChildren(); container.classList.add('flat'); container.dispatchEvent(new Event('flat')); };
  if (!webglAvailable()) { fallback(); return; }
  const observer = new IntersectionObserver(async ([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    try { await build(container); } catch (error) { console.warn('Scene 3D diganti tampilan 2D.', error); fallback(); }
  });
  observer.observe(container);
}

/* Partikel halus yang naik pelan. Mengembalikan fungsi untuk memajukan posisinya. */
export function addDust(THREE, scene, { count, width, height, depth, color }) {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 32;
  const pen = sprite.getContext('2d');
  const soft = pen.createRadialGradient(16, 16, 0, 16, 16, 16);
  soft.addColorStop(0, 'rgba(255,255,255,1)');
  soft.addColorStop(1, 'rgba(255,255,255,0)');
  pen.fillStyle = soft;
  pen.fillRect(0, 0, 32, 32);
  const seeds = Array.from({ length: count }, () => ({ x: (Math.random() - 0.5) * width, y: Math.random() * height, z: (Math.random() - 0.5) * depth, speed: 0.05 + Math.random() * 0.12, phase: Math.random() * 6.28 }));
  const place = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  const geometry = new THREE.BufferGeometry().setAttribute('position', place);
  const dust = new THREE.Points(geometry, new THREE.PointsMaterial({ color, map: new THREE.CanvasTexture(sprite), size: 0.15, transparent: true, opacity: 0.9, toneMapped: false, depthWrite: false }));
  dust.frustumCulled = false;
  scene.add(dust);
  const move = (delta, time) => {
    seeds.forEach((seed, index) => {
      seed.y = (seed.y + seed.speed * delta) % height;
      place.setXYZ(index, seed.x + Math.sin(time * 0.4 + seed.phase) * 0.12, seed.y, seed.z);
    });
    place.needsUpdate = true;
  };
  move(0, 0);
  return move;
}

export function createStage(THREE, container, { fov = 32 } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 100);
  const generator = new THREE.PMREMGenerator(renderer);
  const room = new THREE.RoomEnvironment();
  scene.environment = generator.fromScene(room, 0.04).texture;
  scene.environmentIntensity = 0.55;
  room.dispose();
  generator.dispose();
  container.prepend(renderer.domElement);

  const stage = { renderer, scene, camera, onResize: null, update: null, idle: false };
  let frame = 0, visible = true, last = 0;
  const tick = (time) => {
    frame = 0;
    // Gerakan latar cukup 30 gambar per detik agar laptop tetap ringan.
    if (stage.idle && time - last < 30) { frame = requestAnimationFrame(tick); return; }
    const delta = Math.min((time - last) / 1000 || 0, 0.05);
    last = time;
    const more = stage.update?.(delta, time / 1000);
    renderer.render(scene, camera);
    if (more) stage.invalidate();
  };
  stage.invalidate = () => { if (!frame && visible && !document.hidden) frame = requestAnimationFrame(tick); };
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; stage.invalidate(); }).observe(container);
  document.addEventListener('visibilitychange', stage.invalidate);
  new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    stage.onResize?.(width, height);
    camera.updateProjectionMatrix();
    stage.invalidate();
  }).observe(container);
  renderer.domElement.addEventListener('webglcontextlost', (event) => { event.preventDefault(); container.dispatchEvent(new Event('flat')); });
  return stage;
}
