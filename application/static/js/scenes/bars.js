// Dashboard: kehadiran per kelas sebagai balok kaca. Tinggi balok adalah persentase dari data aktual.
import * as THREE from '../../vendor/three.bundle.js';
import { addDust, createStage, reducedMotion } from './stage.js';

const SCALE = 3.1;  // Tinggi balok untuk 100%.

export default function mount(container, { classes, threshold, onPick, playing }) {
  const stage = createStage(THREE, container, { fov: 28 });
  const { scene, camera, renderer } = stage;
  const group = new THREE.Group();
  scene.add(group);
  const key = new THREE.DirectionalLight('#fff4e0', 2.6);
  key.position.set(4, 8, 6);
  const rim = new THREE.DirectionalLight('#8fc7e0', 1.5);
  rim.position.set(-6, 4, -4);
  scene.add(key, rim);

  const step = 1.18, span = classes.length * step, width = span + 0.5;
  const box = new THREE.BoxGeometry(0.72, 1, 0.72).translate(0, 0.5, 0);
  const edges = new THREE.EdgesGeometry(box);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(width, 0.07, 1.7), new THREE.MeshStandardMaterial({ color: '#24483d', roughness: 0.5 }));
  floor.position.y = -0.045;
  group.add(floor);

  const bars = classes.map((item, index) => {
    const low = item.zone === 'kurang', near = item.zone === 'mendekati';
    const tone = low ? ['#e06a5c', '#ffd0c8', '#f08a7d'] : near ? ['#e0a03a', '#ffe2ad', '#e0a03a'] : ['#3fae86', '#c9f2df', '#5fe0b0'];
    const bar = new THREE.Group();
    const glass = new THREE.Mesh(box, new THREE.MeshPhysicalMaterial({ color: tone[0], roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.1, transparent: true, opacity: 0.74, emissive: tone[2], emissiveIntensity: 0 }));
    glass.userData.index = index;
    const line = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: tone[1], transparent: true, opacity: 0.55 }));
    bar.add(glass, line);
    bar.position.x = (index + 0.5) * step - span / 2;
    group.add(bar);
    const value = Object.assign(document.createElement('span'), { className: 'scene-label num', textContent: '' });
    const name = Object.assign(document.createElement('span'), { className: 'scene-label name', textContent: item.short });
    container.append(value, name);
    return { bar, glass, line, value, name, height: Math.max(item.percent / 100 * SCALE, 0.03) };
  });

  // Bidang batas kehadiran.
  const limit = new THREE.Group();
  const plane = new THREE.PlaneGeometry(width, 1.7).rotateX(-Math.PI / 2);
  limit.add(new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ color: '#e9b45a', transparent: true, opacity: 0.1, depthWrite: false, side: 2 })),
    new THREE.LineSegments(new THREE.EdgesGeometry(plane), new THREE.LineBasicMaterial({ color: '#e9b45a' })));
  limit.position.y = threshold / 100 * SCALE;
  group.add(limit);

  const drift = addDust(THREE, scene, { count: 90, width: width + 3, height: 4.4, depth: 4, color: '#bfeeda' });

  const target = { x: 0, y: 0 }, mouse = new THREE.Vector2(9, 9), ray = new THREE.Raycaster(), point = new THREE.Vector3();
  let clock = 0;
  let picked = -1, grown = reducedMotion ? 1 : 0, size = [1, 1];
  const canvas = renderer.domElement;
  canvas.addEventListener('pointermove', (event) => {
    const area = canvas.getBoundingClientRect();
    mouse.set((event.clientX - area.left) / area.width * 2 - 1, 1 - (event.clientY - area.top) / area.height * 2);
    target.x = mouse.x * 0.16;
    target.y = mouse.y * 0.05;
    stage.invalidate();
  });
  canvas.addEventListener('pointerleave', () => { mouse.set(9, 9); target.x = target.y = 0; stage.invalidate(); });
  canvas.addEventListener('click', () => { if (picked >= 0) location.assign(`/kelas/${classes[picked].id}`); });

  stage.onResize = (w, h) => {
    size = [w, h];
    relabel();
    const tangent = Math.tan(camera.fov * Math.PI / 360);
    const distance = Math.max((width / 2 + 0.75) / (tangent * camera.aspect), 2.75 / tangent);
    camera.position.set(0, 1.55 + distance * 0.24, distance);
    camera.lookAt(0, 1.25, 0);
  };
  // Layar sempit: bulatkan angka dan susun nama kelas dalam dua baris agar tidak bertumpuk.
  const relabel = () => bars.forEach((item, index) => { item.value.textContent = `${classes[index].percent.toLocaleString('id-ID', { maximumFractionDigits: narrow() ? 0 : 1 })}%`; });
  const narrow = () => size[0] / classes.length < 72;
  const place = (node, x, y, z, dy) => {
    point.set(x, y, z).applyMatrix4(group.matrixWorld).project(camera);
    node.style.transform = `translate(${((point.x + 1) / 2 * size[0]).toFixed(1)}px, ${((1 - point.y) / 2 * size[1] + dy).toFixed(1)}px) translateX(-50%)`;
  };
  const base = -0.2;
  group.rotation.y = base;
  // Seluruh susunan mengambang bersama. Tinggi balok terhadap garis batas tetap sesuai data.
  stage.update = (delta) => {
    if (playing) { clock += delta; drift(delta, clock); }
    const sway = Math.sin(clock * 0.45) * 0.09;
    group.position.y = Math.sin(clock * 0.9) * 0.06;
    grown = Math.min(1, grown + delta / 0.9);
    const ease = reducedMotion ? 1 : 1 - Math.exp(-delta * 7);
    group.rotation.y += (base + sway + target.x - group.rotation.y) * ease;
    group.rotation.x += (target.y - group.rotation.x) * ease;
    group.updateMatrixWorld();
    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObjects(bars.map((item) => item.glass))[0]?.object.userData.index ?? -1;
    if (hit !== picked) { picked = hit; canvas.style.cursor = hit >= 0 ? 'pointer' : ''; onPick(classes[hit]); }
    bars.forEach((item, index) => {
      const share = Math.max(0, Math.min(1, grown * 1.5 - index * 0.5 / bars.length));
      const height = item.height * (1 - (1 - share) ** 3) || 0.001;
      item.bar.scale.y = height;
      item.glass.material.opacity = index === picked ? 0.95 : 0.74;
      item.line.material.opacity = index === picked ? 1 : 0.55;
      // Kilau berjalan dari kiri ke kanan setiap 7 detik.
      const wave = (clock % 7) / 7 * (bars.length + 6) - 3 - index;
      item.glass.material.emissiveIntensity = clock ? 0.42 * Math.exp(-wave * wave * 0.6) : 0;
      place(item.value, item.bar.position.x, height, 0, -30);
      place(item.name, item.bar.position.x, 0, 0.85, 10 + (narrow() && index % 2 ? 17 : 0));
    });
    stage.idle = playing && grown >= 1 && mouse.x === 9;
    return playing || grown < 1 || Math.abs(base + sway + target.x - group.rotation.y) > 0.0008 || Math.abs(target.y - group.rotation.x) > 0.0008;
  };
  stage.invalidate();
  return { play(value) { playing = value; stage.invalidate(); } };
}
