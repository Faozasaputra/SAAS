/* Efek kedalaman pada gambar gedung. Peta kedalaman menggeser bagian dekat lebih jauh daripada bagian jauh,
   sehingga gedung terasa tiga dimensi saat kursor bergerak. Bila WebGL tidak ada, gambar biasa tetap tampil. */
import { isDark, motion } from '../core/prefs.js';

const VERTEX = 'attribute vec2 p; varying vec2 v; void main() { v = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }';
const FRAGMENT = `precision mediump float; varying vec2 v; uniform sampler2D photo, depth; uniform vec2 scale, origin, shift;
void main() {
  vec2 uv = origin + vec2(v.x, 1. - v.y) * scale;
  vec2 moved = uv;
  for (int i = 0; i < 4; i++) moved = uv - shift * (texture2D(depth, moved).r - .28);
  gl_FragColor = texture2D(photo, clamp(moved, .001, .999));
}`;
const FOCUS = [0.48, 0.62], ZOOM = 0.955;

export function startCampus(box) {
  const canvas = document.createElement('canvas');
  const gl = motion() === 'nonaktif' ? null : canvas.getContext('webgl', { antialias: false });
  if (!gl) return;
  canvas.setAttribute('aria-hidden', 'true');
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.bindAttribLocation(program, 0, 'p');
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const at = Object.fromEntries(['photo', 'depth', 'scale', 'origin', 'shift'].map((name) => [name, gl.getUniformLocation(program, name)]));
  const load = (unit, image) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [key, value] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
  };
  const picture = async (source) => { const image = new Image(); image.src = source; await image.decode(); return image; };

  const target = [0, 0], current = [0, 0];
  let frame = 0, last = 0, ready = false;
  const draw = (time) => {
    frame = 0;
    if (time - last < 30) { schedule(); return; }  // Cukup 30 gambar per detik.
    last = time;
    const idle = motion() === 'aktif' ? [Math.sin(time / 2600) * 0.45, Math.cos(time / 3400) * 0.22] : [0, 0];
    const goal = [target[0] + idle[0], target[1] + idle[1]];
    current.forEach((value, index) => { current[index] += (goal[index] - value) * 0.07; });
    gl.uniform2f(at.shift, current[0] * 0.03, current[1] * 0.014);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (motion() === 'aktif' || Math.hypot(goal[0] - current[0], goal[1] - current[1]) > 0.002) schedule();
  };
  const schedule = () => { if (ready && !frame && !document.hidden) frame = requestAnimationFrame(draw); };
  const resize = () => {
    const { clientWidth: width, clientHeight: height } = box, ratio = Math.min(devicePixelRatio, 1.5);
    if (!width || !height) return;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    gl.viewport(0, 0, canvas.width, canvas.height);
    // Potongan gambar sama dengan object-fit: cover, sedikit diperbesar agar tepi gambar tidak terlihat saat bergeser.
    const span = [Math.min(1, width / height) * ZOOM, Math.min(1, height / width) * ZOOM];
    gl.uniform2f(at.scale, ...span);
    gl.uniform2f(at.origin, (1 - span[0]) * FOCUS[0], (1 - span[1]) * FOCUS[1]);
    schedule();
  };
  const paint = async () => {
    load(0, await picture(box.querySelector(isDark() ? '.night' : '.day').src));
    schedule();
  };
  Promise.all([paint(), picture(box.dataset.depth).then((image) => load(1, image))]).then(() => {
    gl.uniform1i(at.photo, 0);
    gl.uniform1i(at.depth, 1);
    ready = true;
    box.append(canvas);
    new ResizeObserver(resize).observe(box);
    requestAnimationFrame(() => canvas.classList.add('ready'));
  }).catch(() => { /* Gambar biasa sudah tampil. */ });
  addEventListener('pointermove', (event) => { target[0] = (event.clientX / innerWidth - 0.5) * 2; target[1] = (event.clientY / innerHeight - 0.5) * 2; schedule(); });
  document.addEventListener('visibilitychange', schedule);
  addEventListener('tampilan', () => { if (ready) paint(); });
  canvas.addEventListener('webglcontextlost', () => { ready = false; canvas.remove(); });
}
