import * as THREE from 'three';

const _cache = new Map();

function makeCanvasTexture(key, width, height, drawFn, repeatX = 1, repeatY = 1) {
  if (_cache.has(key)) return _cache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  _cache.set(key, tex);
  return tex;
}

/**
 * Stylized comic sandstone / desert track texture with wind ripples, subtle grit & ink lines.
 * Designed to multiply cleanly with vertex colors!
 */
export function getTrackDetailTexture() {
  return makeCanvasTexture(
    'track_detail',
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#f5f0e8';
      ctx.fillRect(0, 0, w, h);

      // Subtle comic sand ripples & strata
      ctx.strokeStyle = 'rgba(42, 28, 22, 0.14)';
      ctx.lineWidth = 3;
      for (let y = 16; y < h; y += 32) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 32) {
          const wy = y + Math.sin((x / w) * Math.PI * 4 + y * 0.1) * 5;
          if (x === 0) ctx.moveTo(x, wy);
          else ctx.lineTo(x, wy);
        }
        ctx.stroke();
      }

      // Scattered desert pebbles & ink cross-hatch speckles
      for (let i = 0; i < 160; i++) {
        const px = (i * 97) % w;
        const py = (i * 151) % h;
        const r = 1.5 + (i % 4);
        ctx.fillStyle = i % 3 === 0 ? 'rgba(30, 22, 20, 0.16)' : 'rgba(255, 250, 240, 0.28)';
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Stylized panel/slab seams
      ctx.strokeStyle = 'rgba(30, 22, 20, 0.12)';
      ctx.lineWidth = 2;
      for (let x = 0; x < w; x += 128) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
    },
    1,
    1
  );
}

/**
 * Hexagonal Moon Salt Lake texture (Red Scarf Stage 4 style!)
 */
export function getSaltHexTexture() {
  return makeCanvasTexture(
    'salt_hex',
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#eef5ff';
      ctx.fillRect(0, 0, w, h);

      const r = 42;
      const dx = r * 1.5;
      const dy = r * Math.sqrt(3);

      ctx.strokeStyle = '#394b78';
      ctx.lineWidth = 3.5;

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
            ctx.fillStyle = '#d3e4fa';
            ctx.fill();
          } else if ((row * 2 + col) % 5 === 0) {
            ctx.fillStyle = '#c4d8f5';
            ctx.fill();
          }
          ctx.stroke();
        }
      }
    },
    1,
    1
  );
}

/**
 * Podracer metallic comic armor panel texture with rivets & panel seams.
 */
export function getArmorPanelTexture() {
  return makeCanvasTexture(
    'armor_panel',
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);

      // Subtle brushed highlight band
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, 'rgba(255,255,255,0.25)');
      grad.addColorStop(0.5, 'rgba(220,215,210,0.0)');
      grad.addColorStop(1, 'rgba(30,22,20,0.14)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Ink panel lines
      ctx.strokeStyle = 'rgba(30, 22, 20, 0.35)';
      ctx.lineWidth = 3;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.beginPath();
      ctx.moveTo(10, h * 0.5);
      ctx.lineTo(w - 10, h * 0.5);
      ctx.moveTo(w * 0.5, 10);
      ctx.lineTo(w * 0.5, h - 10);
      ctx.stroke();

      // Corner rivets
      ctx.fillStyle = 'rgba(30, 22, 20, 0.45)';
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
    },
    1,
    1
  );
}

/**
 * Yellow/Black industrial hazard stripes for Spiked Ram bumpers & Pit Bay!
 */
export function getHazardStripeTexture() {
  return makeCanvasTexture(
    'hazard_stripe',
    256,
    256,
    (ctx, w, h) => {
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
    },
    2,
    1
  );
}

/**
 * Crisp checkered Start/Finish road decal texture.
 */
export function getCheckeredTexture() {
  return makeCanvasTexture(
    'checkered',
    512,
    128,
    (ctx, w, h) => {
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
    },
    1,
    1
  );
}
