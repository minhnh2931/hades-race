import * as THREE from 'three';
import { BIOMES } from './config.js';
import {
  TRACK_SPLINE_COORDS,
  loadTrackLayout,
  resetTrackLayout,
  saveTrackLayout,
} from './trackLayout.js';

const canvas = document.getElementById('map-canvas');
const ctx = canvas.getContext('2d');
const hoverInfo = document.getElementById('hover-info');
const statsBox = document.getElementById('stats-box');
const toastEl = document.getElementById('toast');
const biomeLegend = document.getElementById('biome-legend');

const controlPts = TRACK_SPLINE_COORDS.map(([x, y, z]) => new THREE.Vector3(x, y, z));
const spline = new THREE.CatmullRomCurve3(controlPts, true, 'catmullrom', 0.45);
const worldUp = new THREE.Vector3(0, 1, 0);

function getBiomeAtT(t) {
  const nt = ((t % 1) + 1) % 1;
  return BIOMES.find((b) => nt >= b.tStart && nt < b.tEnd) || BIOMES[0];
}

function getWidthAtT(t, biome) {
  if (t > 0.96 || t < 0.04) return 104;
  if (biome.id === 'saltlake') return 136;
  if (biome.id === 'aqueduct') return 84;
  if (biome.id === 'boulders') return 96;
  if (biome.id === 'skybridge') return 88;
  if (biome.id === 'hades') return 96;
  return 92;
}

const SAMPLES = 900;
const samples = [];
for (let i = 0; i < SAMPLES; i++) {
  const t = i / SAMPLES;
  const pos = spline.getPointAt(t);
  const tangent = spline.getTangentAt(t).normalize();
  const right = new THREE.Vector3().crossVectors(tangent, worldUp).normalize();
  const biome = getBiomeAtT(t);
  const width = getWidthAtT(t, biome);
  samples.push({ t, pos, tangent, right, biome, width });
}

biomeLegend.innerHTML = BIOMES.map((b) => {
  const hex = `#${b.trackColor.toString(16).padStart(6, '0')}`;
  return `<div class="leg-pill"><span class="dot" style="background:${hex}"></span>${b.nameVi}</div>`;
}).join('');

let layout = loadTrackLayout();
let activeTool = 'barrier';
let hoverTrack = null;

const view = {
  cx: 100,
  cz: 140,
  scale: 0.34,
  panning: false,
  lastX: 0,
  lastY: 0,
};

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => toastEl.classList.add('hidden'), 2000);
}

function worldToScreen(wx, wz) {
  return [
    canvas.width * 0.5 + (wx - view.cx) * view.scale,
    canvas.height * 0.5 + (wz - view.cz) * view.scale,
  ];
}

function screenToWorld(sx, sy) {
  return [
    view.cx + (sx - canvas.width * 0.5) / view.scale,
    view.cz + (sy - canvas.height * 0.5) / view.scale,
  ];
}

function itemWorldPos(t, latRatio = 0) {
  const s = samples[Math.floor((((t % 1) + 1) % 1) * SAMPLES) % SAMPLES];
  return [
    s.pos.x + s.right.x * latRatio * s.width * 0.5,
    s.pos.z + s.right.z * latRatio * s.width * 0.5,
  ];
}

function projectScreenToTrack(sx, sy) {
  const [wx, wz] = screenToWorld(sx, sy);
  let best = null;
  let bestDistSq = Infinity;
  for (const s of samples) {
    const dx = wx - s.pos.x;
    const dz = wz - s.pos.z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = s;
    }
  }
  if (!best) return null;
  const dx = wx - best.pos.x;
  const dz = wz - best.pos.z;
  const lateral = dx * best.right.x + dz * best.right.z;
  const latRatio = Math.max(-0.84, Math.min(0.84, lateral / (best.width * 0.5)));
  const px = best.pos.x + best.right.x * latRatio * (best.width * 0.5);
  const pz = best.pos.z + best.right.z * latRatio * (best.width * 0.5);
  return {
    t: +best.t.toFixed(4),
    lat: +latRatio.toFixed(2),
    wx: px,
    wz: pz,
    distFromRoad: Math.sqrt(bestDistSq),
    biome: best.biome,
  };
}

function findNearestItem(wx, wz, maxWorldDist = 35) {
  let best = null;
  let bestDist = maxWorldDist;
  const buckets = [
    ['ammoDepots', layout.ammoDepots],
    ['traps', layout.traps],
  ];
  for (const [listName, arr] of buckets) {
    arr.forEach((item, index) => {
      const [ix, iz] = itemWorldPos(item.t, item.lat ?? 0);
      const d = Math.hypot(wx - ix, wz - iz);
      if (d < bestDist) {
        bestDist = d;
        best = { listName, index };
      }
    });
  }
  return best;
}

function updateStatsUI() {
  statsBox.innerHTML = `
    🧱 Vật cản cứng: <strong>${layout.traps.length}</strong><br/>
    🔋 Trạm tiếp đạn: <strong>${layout.ammoDepots.length}</strong><br/>
    🛣️ Bề rộng đường: <strong>84m – 136m (×2)</strong>
  `;
}

const TOOL_STYLES = {
  ammo: { icon: '🔋', color: '#34c759' },
  barrier: { icon: '🧱', color: '#e64b35' },
};

function drawMarker(t, lat, style) {
  const [wx, wz] = itemWorldPos(t, lat);
  const [sx, sy] = worldToScreen(wx, wz);
  const r = Math.max(8, Math.min(16, 18 * view.scale + 5));

  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fillStyle = style.color;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#1e1614';
  ctx.stroke();

  ctx.font = `${Math.round(r * 1.15)}px "Segoe UI Emoji", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(style.icon, sx, sy + 1);
}

function draw() {
  if (canvas.width !== canvas.clientWidth || canvas.height !== canvas.clientHeight) {
    canvas.width = canvas.clientWidth;
    canvas.height = canvas.clientHeight;
  }

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1;
  const gridStep = Math.max(24, 150 * view.scale);
  for (let x = (canvas.width * 0.5) % gridStep; x < canvas.width; x += gridStep) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
  }
  for (let y = (canvas.height * 0.5) % gridStep; y < canvas.height; y += gridStep) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
  }

  for (let i = 0; i < SAMPLES; i++) {
    const s0 = samples[i];
    const s1 = samples[(i + 1) % SAMPLES];
    const [x0, y0] = worldToScreen(s0.pos.x, s0.pos.z);
    const [x1, y1] = worldToScreen(s1.pos.x, s1.pos.z);

    ctx.strokeStyle = '#1e1614';
    ctx.lineWidth = s0.width * view.scale + 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    ctx.strokeStyle = `#${s0.biome.trackColor.toString(16).padStart(6, '0')}`;
    ctx.lineWidth = s0.width * view.scale;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }

  const s0 = samples[0];
  const [lX, lY] = worldToScreen(s0.pos.x - s0.right.x * 52, s0.pos.z - s0.right.z * 52);
  const [rX, rY] = worldToScreen(s0.pos.x + s0.right.x * 52, s0.pos.z + s0.right.z * 52);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(lX, lY);
  ctx.lineTo(rX, rY);
  ctx.stroke();

  for (const a of layout.ammoDepots) drawMarker(a.t, a.lat ?? 0, TOOL_STYLES.ammo);
  for (const tr of layout.traps) drawMarker(tr.t, tr.lat ?? 0, TOOL_STYLES.barrier);

  if (hoverTrack && hoverTrack.distFromRoad < 90) {
    const [hx, hy] = worldToScreen(hoverTrack.wx, hoverTrack.wz);
    ctx.beginPath();
    ctx.arc(hx, hy, 12, 0, Math.PI * 2);
    ctx.strokeStyle = activeTool === 'erase' ? '#ff3b30' : '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  requestAnimationFrame(draw);
}

document.querySelectorAll('.tool-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tool-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    activeTool = btn.dataset.tool;
  });
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('pointerdown', (e) => {
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;

  if (e.button === 1 || (e.button === 0 && e.shiftKey)) {
    view.panning = true;
    view.lastX = e.clientX;
    view.lastY = e.clientY;
    return;
  }

  const [wx, wz] = screenToWorld(sx, sy);

  if (e.button === 2 || activeTool === 'erase') {
    const hit = findNearestItem(wx, wz, 38 / Math.max(0.25, view.scale * 2.2));
    if (hit) {
      layout[hit.listName].splice(hit.index, 1);
      updateStatsUI();
      showToast('🗑️ Đã xóa điểm!');
    }
    return;
  }

  const proj = projectScreenToTrack(sx, sy);
  if (!proj || proj.distFromRoad > 80) {
    showToast('⚠️ Hãy click vào bên trong đường đua!');
    return;
  }

  if (activeTool === 'ammo') {
    layout.ammoDepots.push({ t: proj.t, lat: proj.lat });
  } else {
    layout.traps.push({ type: 'barrier', t: proj.t, lat: proj.lat });
  }
  updateStatsUI();
});

canvas.addEventListener('pointermove', (e) => {
  if (view.panning) {
    view.cx -= (e.clientX - view.lastX) / view.scale;
    view.cz -= (e.clientY - view.lastY) / view.scale;
    view.lastX = e.clientX;
    view.lastY = e.clientY;
    return;
  }
  const rect = canvas.getBoundingClientRect();
  hoverTrack = projectScreenToTrack(e.clientX - rect.left, e.clientY - rect.top);
  if (hoverTrack) {
    hoverInfo.textContent = `${hoverTrack.biome.nameVi} • t=${hoverTrack.t.toFixed(3)} • làn=${hoverTrack.lat > 0 ? '+' : ''}${hoverTrack.lat}`;
  }
});

window.addEventListener('pointerup', () => {
  view.panning = false;
});

canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.14 : 0.88;
    view.scale = Math.max(0.16, Math.min(2.4, view.scale * factor));
  },
  { passive: false }
);

document.getElementById('btn-save').addEventListener('click', () => {
  saveTrackLayout(layout);
  showToast('💾 Đã lưu Map! Vào game sẽ tự áp dụng.');
});

document.getElementById('btn-save-play').addEventListener('click', () => {
  saveTrackLayout(layout);
  window.location.href = 'index.html';
});

document.getElementById('btn-reset').addEventListener('click', () => {
  layout = resetTrackLayout();
  updateStatsUI();
  showToast('🔄 Đã khôi phục Map mặc định!');
});

document.getElementById('btn-copy-json').addEventListener('click', () => {
  navigator.clipboard?.writeText(JSON.stringify(layout, null, 2)).then(() => {
    showToast('📋 Đã copy JSON layout!');
  });
});

updateStatsUI();
draw();
