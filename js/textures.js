import * as THREE from 'three';
import { REWARD_CARDS } from './config.js';

const _cache = new Map();

function makeCanvasTexture(key, width, height, drawFn, repeatX = 1, repeatY = 1, clamp = false) {
  if (_cache.has(key)) return _cache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  _cache.set(key, tex);
  return tex;
}

export function getTrackDetailTexture() {
  return makeCanvasTexture('track_detail_hd', 1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#f8f3eb';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 64) {
      ctx.fillStyle = y % 128 === 0 ? 'rgba(180, 120, 80, 0.08)' : 'rgba(255, 245, 225, 0.1)';
      ctx.fillRect(0, y, w, 34);
    }
    ctx.strokeStyle = 'rgba(42, 26, 18, 0.16)';
    ctx.lineWidth = 3;
    for (let y = 24; y < h; y += 44) {
      ctx.beginPath();
      for (let x = 0; x <= w; x += 32) {
        const wy = y + Math.sin((x / w) * Math.PI * 6 + y * 0.08) * 6;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(30, 22, 20, 0.15)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 90; i++) {
      const rx = (i * 173) % w;
      const ry = (i * 257) % h;
      const len = 18 + (i % 28);
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + len, ry + ((i % 3) - 1) * 8);
      ctx.stroke();
    }
    for (let i = 0; i < 320; i++) {
      const px = (i * 131 + 41) % w;
      const py = (i * 199 + 17) % h;
      const r = 1.6 + (i % 5);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(30, 22, 20, 0.2)' : 'rgba(255, 250, 238, 0.35)';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

export function getStoneBrickTexture() {
  return makeCanvasTexture('stone_brick', 512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#f2e6d8';
    ctx.fillRect(0, 0, w, h);
    const rows = 8;
    const rowH = h / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      const cols = 4;
      const colW = w / cols;
      const offset = (r % 2) * (colW * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * colW + offset;
        const shade = ((r * 7 + c * 13 + 50) % 5) * 6;
        ctx.fillStyle = `rgb(${245 - shade}, ${232 - shade}, ${216 - shade})`;
        ctx.fillRect(x + 3, y + 3, colW - 6, rowH - 6);
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.fillRect(x + 3, y + 3, colW - 6, 5);
        ctx.strokeStyle = 'rgba(30, 22, 20, 0.55)';
        ctx.lineWidth = 3.5;
        ctx.strokeRect(x + 2, y + 2, colW - 4, rowH - 4);
      }
    }
    ctx.strokeStyle = 'rgba(30, 22, 20, 0.35)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 16; i++) {
      const cx = (i * 97) % w;
      const cy = (i * 139) % h;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + 14, cy + 12);
      ctx.lineTo(cx + 8, cy + 26);
      ctx.stroke();
    }
  }, 2, 2);
}

export function getSaltHexTexture() {
  return makeCanvasTexture('salt_hex_hd', 512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#eef5ff';
    ctx.fillRect(0, 0, w, h);
    const r = 42;
    const dx = r * 1.5;
    const dy = r * Math.sqrt(3);
    ctx.strokeStyle = '#334675';
    ctx.lineWidth = 4;
    for (let row = -1; row < h / dy + 2; row++) {
      for (let col = -1; col < w / dx + 2; col++) {
        const cx = col * dx;
        const cy = row * dy + (col % 2 === 0 ? 0 : dy * 0.5);
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const ang = (Math.PI / 3) * k;
          const hx = cx + r * Math.cos(ang);
          const hy = cy + r * Math.sin(ang);
          if (k === 0) ctx.moveTo(hx, hy);
          else ctx.lineTo(hx, hy);
        }
        ctx.closePath();
        if ((row + col) % 3 === 0) {
          ctx.fillStyle = '#cfe2fa';
          ctx.fill();
        } else if ((row * 2 + col) % 5 === 0) {
          ctx.fillStyle = '#bdd5f5';
          ctx.fill();
        }
        ctx.stroke();
      }
    }
  });
}

export function getArmorPanelTexture() {
  return makeCanvasTexture('armor_panel', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, 'rgba(255,255,255,0.28)');
    grad.addColorStop(0.5, 'rgba(220,215,210,0.0)');
    grad.addColorStop(1, 'rgba(30,22,20,0.16)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(30, 22, 20, 0.38)';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.beginPath();
    ctx.moveTo(10, h * 0.5);
    ctx.lineTo(w - 10, h * 0.5);
    ctx.moveTo(w * 0.5, 10);
    ctx.lineTo(w * 0.5, h - 10);
    ctx.stroke();
    ctx.fillStyle = 'rgba(30, 22, 20, 0.48)';
    const pts = [
      [24, 24], [w - 24, 24], [24, h - 24], [w - 24, h - 24],
      [24, h * 0.5 - 12], [w - 24, h * 0.5 - 12],
      [24, h * 0.5 + 12], [w - 24, h * 0.5 + 12],
    ];
    for (const [rx, ry] of pts) {
      ctx.beginPath();
      ctx.arc(rx, ry, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

export function getHazardStripeTexture() {
  return makeCanvasTexture('hazard_stripe', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f6c945';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1e1614';
    const stripeW = 32;
    for (let i = -h; i < w + h; i += stripeW * 2) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + stripeW, 0);
      ctx.lineTo(i + stripeW - h, h);
      ctx.lineTo(i - h, h);
      ctx.closePath();
      ctx.fill();
    }
  }, 2, 1);
}

export function getCheckeredTexture() {
  return makeCanvasTexture('checkered', 512, 128, (ctx, w, h) => {
    const sq = 32;
    for (let y = 0; y < h; y += sq) {
      for (let x = 0; x < w; x += sq) {
        const even = ((x / sq) + (y / sq)) % 2 === 0;
        ctx.fillStyle = even ? '#faf5e8' : '#1e1614';
        ctx.fillRect(x, y, sq, sq);
      }
    }
    ctx.strokeStyle = '#e64b35';
    ctx.lineWidth = 8;
    ctx.strokeRect(0, 0, w, h);
  });
}

export function getCardFaceTexture(cardId) {
  const meta = REWARD_CARDS[cardId] || REWARD_CARDS.hyperboost;
  return makeCanvasTexture(`card_face_${cardId}`, 256, 320, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#fff9eb');
    grad.addColorStop(0.55, meta.color);
    grad.addColorStop(1, '#1e1614');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w * 0.5, h * 0.44);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-14, -120);
      ctx.lineTo(14, -120);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.strokeStyle = '#1e1614';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, w - 18, h - 18);
    ctx.strokeStyle = '#f6c945';
    ctx.lineWidth = 7;
    ctx.strokeRect(18, 18, w - 36, h - 36);

    ctx.fillStyle = '#fffaf0';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.43, 66, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#1e1614';
    ctx.stroke();

    ctx.font = '86px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(meta.icon, w * 0.5, h * 0.45);

    ctx.fillStyle = '#1e1614';
    ctx.fillRect(22, h - 76, w - 44, 48);
    ctx.fillStyle = '#f6c945';
    ctx.font = 'bold 22px "Be Vietnam Pro", sans-serif';
    ctx.fillText(meta.name.toUpperCase().slice(0, 14), w * 0.5, h - 52);
  }, 1, 1, true);
}

export function getOilSlickTexture() {
  return makeCanvasTexture('oil_slick_hd', 256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cx = w * 0.5;
    const cy = h * 0.5;
    ctx.strokeStyle = '#f6c945';
    ctx.lineWidth = 8;
    ctx.setLineDash([16, 12]);
    ctx.beginPath();
    ctx.arc(cx, cy, 118, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    const grad = ctx.createRadialGradient(cx - 20, cy - 20, 15, cx, cy, 108);
    grad.addColorStop(0, '#4f2885');
    grad.addColorStop(0.42, '#171124');
    grad.addColorStop(0.75, '#194a59');
    grad.addColorStop(1, '#120d17');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 106, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#1e1614';
    ctx.stroke();

    ctx.strokeStyle = 'rgba(72, 239, 255, 0.55)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, cy, 70, 0.3, 1.9);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(220, 92, 255, 0.55)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, 46, 2.8, 4.7);
    ctx.stroke();
  }, 1, 1, true);
}

export function getDangerRingTexture() {
  return makeCanvasTexture('danger_ring', 256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cx = w * 0.5;
    const cy = h * 0.5;
    ctx.fillStyle = 'rgba(255, 45, 55, 0.25)';
    ctx.beginPath();
    ctx.arc(cx, cy, 112, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ff2a3c';
    ctx.lineWidth = 12;
    ctx.setLineDash([22, 14]);
    ctx.beginPath();
    ctx.arc(cx, cy, 110, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#f6c945';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, 78, 0, Math.PI * 2);
    ctx.stroke();
  }, 1, 1, true);
}

export function getBoostPadTexture() {
  return makeCanvasTexture('boost_pad', 256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#1b2430';
    ctx.fillRect(0, 0, w, h);
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#0d8fb3');
    grad.addColorStop(1, '#2de1fc');
    ctx.fillStyle = grad;
    ctx.fillRect(14, 14, w - 28, h - 28);
    for (let i = 0; i < 3; i++) {
      const y = 60 + i * 150;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, y);
      ctx.lineTo(w - 36, y + 90);
      ctx.lineTo(w - 36, y + 130);
      ctx.lineTo(w * 0.5, y + 44);
      ctx.lineTo(36, y + 130);
      ctx.lineTo(36, y + 90);
      ctx.closePath();
      ctx.fillStyle = i % 2 === 0 ? '#f6c945' : '#ffffff';
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#1e1614';
      ctx.stroke();
    }
    ctx.lineWidth = 12;
    ctx.strokeStyle = '#1e1614';
    ctx.strokeRect(6, 6, w - 12, h - 12);
  }, 1, 1, true);
}

export function getTurnSignTexture() {
  return makeCanvasTexture('turn_sign', 256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#f6c945';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1e1614';
    for (let i = 0; i < 3; i++) {
      const x = 28 + i * 70;
      ctx.beginPath();
      ctx.moveTo(x, 20);
      ctx.lineTo(x + 40, h * 0.5);
      ctx.lineTo(x, h - 20);
      ctx.lineTo(x + 20, h - 20);
      ctx.lineTo(x + 60, h * 0.5);
      ctx.lineTo(x + 20, 20);
      ctx.closePath();
      ctx.fillStyle = i === 1 ? '#e64b35' : '#1e1614';
      ctx.fill();
    }
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#1e1614';
    ctx.strokeRect(5, 5, w - 10, h - 10);
  }, 1, 1, true);
}

export function getAmmoDepotTexture() {
  return makeCanvasTexture('ammo_depot', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#14261c';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#34c759';
    ctx.lineWidth = 12;
    ctx.strokeRect(10, 10, w - 20, h - 20);

    ctx.fillStyle = '#34c759';
    ctx.font = '88px "Segoe UI Emoji", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🔋', w * 0.5, h * 0.42);

    ctx.fillStyle = '#f6c945';
    ctx.font = 'bold 28px "Be Vietnam Pro", sans-serif';
    ctx.fillText('TIẾP ĐẠN', w * 0.5, h - 42);
  }, 1, 1, true);
}

export function getBarrierTexture() {
  return makeCanvasTexture('solid_barrier', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#3e424b';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e64b35';
    for (let i = -h; i < w + h; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 32, 0);
      ctx.lineTo(i + 32 - h, h);
      ctx.lineTo(i - h, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = '#1e1614';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, w - 14, h - 14);
  }, 1, 1, true);
}

export function getSmokeWispTexture() {
  return makeCanvasTexture('smoke_wisp', 256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    // Multi-lobed organic soft smoke wisp (no hard border!)
    const blobs = [
      [128, 128, 76, 0.55],
      [98, 114, 56, 0.45],
      [158, 118, 54, 0.45],
      [118, 152, 58, 0.40],
      [146, 150, 50, 0.38],
      [128, 92, 48, 0.38],
    ];
    for (const [bx, by, br, alpha] of blobs) {
      const grad = ctx.createRadialGradient(bx, by, br * 0.1, bx, by, br);
      grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
      grad.addColorStop(0.55, `rgba(245, 245, 245, ${alpha * 0.55})`);
      grad.addColorStop(1, 'rgba(240, 240, 240, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 1, 1, true);
}
