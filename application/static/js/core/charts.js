// Grafik Chart.js. Warna dibaca dari token CSS dan grafik digambar ulang saat tema berganti.
import { el, fmt } from './dom.js';
import { color, motion } from './prefs.js';

const live = new Set();
addEventListener('tampilan', () => live.forEach((entry) => { if (entry.canvas.isConnected) entry.draw(false); else live.delete(entry); }));

function mount(label, build) {
  const canvas = el('canvas', { role: 'img', 'aria-label': label });
  const entry = { canvas, chart: null, draw(animate) {
    entry.chart?.destroy();
    Chart.defaults.font.family = '"Plus Jakarta Sans", system-ui, sans-serif';
    Chart.defaults.font.size = 13;
    Chart.defaults.color = color('--ink-2');
    const config = build();
    config.options = { maintainAspectRatio: false, ...config.options, animation: animate && motion() !== 'nonaktif' ? { duration: motion() === 'minimal' ? 350 : 800 } : false };
    entry.chart = new Chart(canvas, config);
  } };
  live.add(entry);
  // Chart.js membutuhkan canvas yang sudah ada di halaman untuk mengukur lebar.
  requestAnimationFrame(() => entry.draw(true));
  return el('div', { class: 'chart' }, canvas);
}

const grid = () => ({ color: color('--line') });
const plain = { display: false };
const tooltip = () => ({ backgroundColor: color('--ink'), titleColor: color('--surface'), bodyColor: color('--surface'), padding: 10, cornerRadius: 8, displayColors: false });
const font = (weight = 600) => `${weight} 13px "Plus Jakarta Sans", sans-serif`;

// Menulis label langsung pada grafik agar garis batas tidak bergantung pada legenda.
const limitLine = (value, axis) => ({ id: 'limit', afterDatasetsDraw({ ctx, chartArea: area, scales }) {
  const at = scales[axis].getPixelForValue(value);
  ctx.save();
  ctx.strokeStyle = color('--amber-mark');
  ctx.fillStyle = color('--amber');
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  if (axis === 'y') { ctx.moveTo(area.left, at); ctx.lineTo(area.right, at); } else { ctx.moveTo(at, area.top); ctx.lineTo(at, area.bottom); }
  ctx.stroke();
  ctx.font = font();
  ctx.textAlign = axis === 'y' ? 'right' : 'center';
  ctx.fillText(`Batas ${value}%`, axis === 'y' ? area.right : at, axis === 'y' ? at + 17 : area.top - 6);
  ctx.restore();
} });

export function lineChart(labels, values, threshold) {
  return mount(`Kehadiran per pertemuan. ${labels.map((label, index) => `${label} ${fmt.percent(values[index])}`).join(', ')}`, () => {
    const accent = color('--accent-mark');
    return { type: 'line', plugins: [limitLine(threshold, 'y')],
      data: { labels, datasets: [{ label: 'Kehadiran', data: values, borderColor: accent, backgroundColor: accent, borderWidth: 2, pointRadius: 4, pointHoverRadius: 6, tension: 0 }] },
      options: { interaction: { mode: 'index', intersect: false }, scales: { x: { grid: plain, border: grid() }, y: { min: 0, max: 100, grid: grid(), border: plain, ticks: { stepSize: 25, callback: (value) => `${value}%` } } },
        plugins: { legend: plain, tooltip: { ...tooltip(), callbacks: { label: (item) => `Kehadiran ${fmt.percent(item.parsed.y)}` } } } } };
  });
}

export function columnChart(labels, values, name) {
  return mount(`${name}. ${labels.map((label, index) => `${label} ${values[index]}`).join(', ')}`, () => ({
    type: 'bar', plugins: [{ id: 'direct', afterDatasetsDraw(chart) { const { ctx } = chart; write(ctx, () => chart.getDatasetMeta(0).data.forEach((bar, index) => ctx.fillText(values[index], bar.x, bar.y - 8))); } }],
    data: { labels, datasets: [{ label: name, data: values, backgroundColor: color('--accent-mark'), borderRadius: 4, maxBarThickness: 48 }] },
    options: { layout: { padding: { top: 22 } }, scales: { x: { grid: plain, border: grid() }, y: { beginAtZero: true, display: false } }, plugins: { legend: plain, tooltip: tooltip() } },
  }));
}

function write(ctx, run, align = 'center') {
  ctx.save();
  ctx.fillStyle = color('--ink');
  ctx.font = font();
  ctx.textAlign = align;
  ctx.textBaseline = align === 'center' ? 'alphabetic' : 'middle';
  run();
  ctx.restore();
}

/* Balok mendatar untuk membandingkan kelas. rows: { label, value, id }. limit menggambar batas kehadiran. */
export function rankChart(rows, name, { unit = '', limit, zoneOf } = {}) {
  const text = (value) => (unit === '%' ? fmt.percent(value) : fmt.number(value));
  const box = mount(`${name}. ${rows.map((row) => `${row.label} ${text(row.value)}`).join(', ')}`, () => {
    const zones = { aman: color('--accent-mark'), mendekati: color('--amber-mark'), kurang: color('--red-mark') };
    return { type: 'bar', plugins: [...(limit ? [limitLine(limit, 'x')] : []),
      { id: 'direct', afterDatasetsDraw(chart) { const { ctx } = chart; write(ctx, () => chart.getDatasetMeta(0).data.forEach((bar, index) => ctx.fillText(text(rows[index].value), bar.x + 8, bar.y + 1)), 'left'); } }],
      data: { labels: rows.map((row) => row.label), datasets: [{ label: name, data: rows.map((row) => row.value), backgroundColor: rows.map((row) => zones[zoneOf?.(row) ?? 'aman']), borderRadius: 4, maxBarThickness: 22 }] },
      options: { indexAxis: 'y', layout: { padding: { right: 56, top: limit ? 16 : 0 } }, onClick: (_, [hit]) => hit && location.assign(`/kelas/${rows[hit.index].id}`),
        onHover: (event, hits) => { event.native.target.style.cursor = hits.length ? 'pointer' : ''; },
        scales: { x: { min: 0, max: 100, display: false }, y: { grid: plain, border: grid(), ticks: { autoSkip: false, crossAlign: 'far', callback(value) { const label = this.getLabelForValue(value), room = this.chart.width < 420 ? 14 : 26; return label.length > room ? `${label.slice(0, room - 1)}…` : label; } } } },
        plugins: { legend: plain, tooltip: { ...tooltip(), callbacks: { label: (item) => `${name} ${text(item.parsed.x)}` } } } } };
  });
  box.style.minHeight = `${Math.max(200, rows.length * 38 + 30)}px`;
  return box;
}
