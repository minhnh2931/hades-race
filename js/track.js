import * as THREE from 'three';
import { BIOMES, CARD_KEYS, TRACK_CONFIG } from './config.js';
import { addInkOutline, createToonMaterial } from './toon.js';
import {
  getAmmoDepotTexture,
  getBarrierTexture,
  getCardFaceTexture,
  getCheckeredTexture,
  getDangerRingTexture,
  getHazardStripeTexture,
  getOilSlickTexture,
  getSaltHexTexture,
  getStoneBrickTexture,
  getBoostPadTexture,
  getTurnSignTexture,
  getTrackDetailTexture,
} from './textures.js';
import { TRACK_SPLINE_COORDS, loadTrackLayout } from './trackLayout.js';

const CONTROL_POINTS = TRACK_SPLINE_COORDS.map(([x, y, z]) => new THREE.Vector3(x, y, z));

export function getBiomeAtT(t) {
  const nt = ((t % 1) + 1) % 1;
  for (const b of BIOMES) {
    if (nt >= b.tStart && nt < b.tEnd) return b;
  }
  return BIOMES[0];
}

// Deterministic terrain height bump function shared by mesh builder AND physics!
export function computeBumpOffset(t, latRatio) {
  const nt = ((t % 1) + 1) % 1;
  const biome = getBiomeAtT(nt);

  // Smooth jump ramps at specific track positions
  const rampCenters = [0.11, 0.28, 0.44, 0.62, 0.78, 0.94];
  let ramp = 0;
  for (const rc of rampCenters) {
    const d = Math.abs(nt - rc);
    if (d < 0.011 && Math.abs(latRatio) < 0.55) {
      const u = 1 - d / 0.011;
      ramp += Math.sin(u * Math.PI) * 3.8;
    }
  }

  if (biome.id === 'boulders') {
    // Pronounced washboard ridges + rocky moguls
    const wave1 = Math.sin(nt * 420) * 0.95;
    const wave2 = Math.cos(nt * 210 + latRatio * 4.5) * 0.85;
    const wave3 = Math.sin(nt * 760 - latRatio * 3.0) * 0.35;
    return wave1 + wave2 + wave3 + ramp;
  }

  if (biome.id === 'aqueduct') {
    const subtle = Math.sin(nt * 300 + latRatio * 2.0) * 0.25;
    return subtle + ramp;
  }

  if (biome.id === 'canyon') {
    const dune = Math.sin(nt * 180 + latRatio * 2.5) * 0.28;
    return dune + ramp;
  }

  // Salt lake is glassy flat
  return ramp;
}

export class RaceTrack {
  constructor(scene) {
    this.scene = scene;
    this.spline = new THREE.CatmullRomCurve3(CONTROL_POINTS, true, 'catmullrom', 0.45);
    this.totalLength = this.spline.getLength();
    this.numSamples = TRACK_CONFIG.numSamples;
    this.samples = [];

    // Dynamic world entities along the track (driven by trackLayout / 2D Editor)
    this.layout = loadTrackLayout();
    this.pickups = [];
    this.ammoDepots = [];
    this.traps = [];
    this.boostGates = [];
    this.boostPads = [];
    this.animatedProps = [];

    this._buildSamples();
    this._buildTrackMesh();
    this._buildEnvironmentProps();
    this._buildPickupsAndTraps();
    this._buildBoostPadsAndSigns();
  }

  _buildBoostPadsAndSigns() {
    // Mario-Kart style turbo chevron pads from layout
    const padTex = getBoostPadTexture();
    for (const item of this.layout.boostPads || []) {
      const t = item.t;
      const latRatio = item.lat ?? 0;
      const s = this.sampleAt(t);
      const pos = new THREE.Vector3().copy(s.pos).addScaledVector(s.right, latRatio * s.width * 0.5);
      pos.y += computeBumpOffset(t, latRatio) + 0.2;
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(7.5, 14),
        new THREE.MeshBasicMaterial({ map: padTex, polygonOffset: true, polygonOffsetFactor: -2 })
      );
      mesh.rotation.order = 'YXZ';
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.y = Math.atan2(-s.tangent.x, -s.tangent.z);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      this.boostPads.push({ t, pos, radius: 5.8, mesh });
    }

    // Corner chevron warning signs on the outer edge of bends
    const signTex = getTurnSignTexture();
    for (const t of [0.09, 0.19, 0.27, 0.36, 0.48, 0.59, 0.71, 0.79, 0.88, 0.93]) {
      const a = this.sampleAt(t).tangent;
      const b = this.sampleAt(t + 0.012).tangent;
      const turnY = a.y * 0 + (a.z * b.x - a.x * b.z);
      const turnLeft = turnY > 0;
      for (let k = 0; k < 3; k++) {
        const st = t + k * 0.004;
        const s = this.sampleAt(st);
        const outer = turnLeft ? 1 : -1;
        const pos = new THREE.Vector3().copy(s.pos).addScaledVector(s.right, outer * (s.width * 0.5 + 4));
        pos.y += 5.2;
        const sign = new THREE.Mesh(
          new THREE.PlaneGeometry(8, 4),
          new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide })
        );
        sign.position.copy(pos);
        sign.lookAt(pos.clone().sub(s.tangent));
        sign.scale.x = turnLeft ? -1 : 1;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 6, 6), createToonMaterial(0x6c6a74));
        post.position.copy(pos);
        post.position.y -= 3.2;
        this.scene.add(sign, post);
      }
    }
  }

  _buildSamples() {
    const N = this.numSamples;
    const worldUp = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i < N; i++) {
      const t = i / N;
      const pos = this.spline.getPointAt(t);
      const tangent = this.spline.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tangent, worldUp).normalize();
      const up = new THREE.Vector3().crossVectors(right, tangent).normalize();

      const biome = getBiomeAtT(t);
      // Salt lake is super wide for drifting; aqueduct is tighter; start/finish straight is wide
      let width = TRACK_CONFIG.baseWidth;
      if (t > 0.96 || t < 0.04) width = 52;
      else if (biome.id === 'saltlake') width = 70;
      else if (biome.id === 'aqueduct') width = 42;
      else if (biome.id === 'boulders') width = 48;
      else if (biome.id === 'skybridge') width = 44;
      else if (biome.id === 'hades') width = 48;

      // Smooth transition at boundaries
      this.samples.push({
        t,
        pos,
        tangent,
        right,
        up,
        width,
        biome,
        roughness: biome.roughness,
        grip: biome.grip,
      });
    }
  }

  sampleAt(t) {
    const nt = ((t % 1) + 1) % 1;
    const f = nt * this.numSamples;
    const i0 = Math.floor(f) % this.numSamples;
    const i1 = (i0 + 1) % this.numSamples;
    const alpha = f - Math.floor(f);

    const s0 = this.samples[i0];
    const s1 = this.samples[i1];

    const pos = new THREE.Vector3().lerpVectors(s0.pos, s1.pos, alpha);
    const tangent = new THREE.Vector3().lerpVectors(s0.tangent, s1.tangent, alpha).normalize();
    const right = new THREE.Vector3().lerpVectors(s0.right, s1.right, alpha).normalize();
    const up = new THREE.Vector3().lerpVectors(s0.up, s1.up, alpha).normalize();
    const width = s0.width + (s1.width - s0.width) * alpha;
    const roughness = s0.roughness + (s1.roughness - s0.roughness) * alpha;
    const grip = s0.grip + (s1.grip - s0.grip) * alpha;

    return {
      t: nt,
      pos,
      tangent,
      right,
      up,
      width,
      biome: s0.biome,
      roughness,
      grip,
    };
  }

  /**
   * Fast O(1) track projection using hintT (or full search on first call).
   */
  project(worldPos, hintT = null) {
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintT === null || hintT === undefined) {
      for (let i = 0; i < this.numSamples; i++) {
        const dSq = this.samples[i].pos.distanceToSquared(worldPos);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
    } else {
      const centerIdx = Math.floor((((hintT % 1) + 1) % 1) * this.numSamples);
      const window = 36;
      for (let offset = -window; offset <= window; offset++) {
        const idx = (centerIdx + offset + this.numSamples) % this.numSamples;
        const dSq = this.samples[idx].pos.distanceToSquared(worldPos);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = idx;
        }
      }
      // Fallback global check if player teleported far
      if (bestDistSq > 95 * 95) {
        return this.project(worldPos, null);
      }
    }

    const baseSample = this.samples[bestIdx];
    const delta = new THREE.Vector3().subVectors(worldPos, baseSample.pos);
    const along = delta.dot(baseSample.tangent);
    const tOffset = along / this.totalLength;
    const refinedT = ((baseSample.t + tOffset) % 1 + 1) % 1;
    const s = this.sampleAt(refinedT);

    const diff = new THREE.Vector3().subVectors(worldPos, s.pos);
    const lateral = diff.dot(s.right);
    const halfW = s.width * 0.5;
    const latRatio = lateral / Math.max(1, halfW);
    const bump = computeBumpOffset(refinedT, latRatio);

    return {
      t: refinedT,
      sample: s,
      lateral,
      latRatio,
      halfWidth: halfW,
      surfaceY: s.pos.y + bump,
      roughness: s.roughness,
      grip: s.grip,
      biome: s.biome,
    };
  }

  _buildTrackMesh() {
    const N = this.numSamples;
    // Cross-section profile points (ratio of halfWidth): outer-left cliff -> track -> outer-right cliff
    const cols = 13; // 0..12 across width
    const positions = [];
    const colors = [];
    const uvs = [];
    const indices = [];

    const cTrack = new THREE.Color();
    const cEdge = new THREE.Color();
    const cCliff = new THREE.Color();
    const cSaltLine = new THREE.Color(0x526b9c);

    for (let i = 0; i <= N; i++) {
      const idx = i % N;
      const s = this.samples[idx];
      const halfW = s.width * 0.5;
      const b = s.biome;

      cTrack.setHex(b.trackColor);
      cEdge.setHex(b.groundColor);
      cCliff.setHex(b.cliffColor);

      // Stepped block height variation for canyon walls (Minecraft / Red Scarf terraced vibe)
      const wallStep = 18 + Math.floor((Math.sin(i * 0.35) + 1) * 4) * 3.2;
      const wallStepR = 18 + Math.floor((Math.cos(i * 0.28) + 1) * 4) * 3.2;

      for (let c = 0; c < cols; c++) {
        let lat = 0;
        let heightOffset = 0;
        const vertColor = new THREE.Color();

        if (c === 0) {
          lat = -halfW - 36;
          heightOffset = wallStep + 10;
          vertColor.copy(cCliff).multiplyScalar(0.86);
        } else if (c === 1) {
          lat = -halfW - 14;
          heightOffset = wallStep;
          vertColor.copy(cCliff);
        } else if (c === 2) {
          lat = -halfW - 4.5;
          heightOffset = b.id === 'saltlake' ? 2.5 : 8.5;
          vertColor.copy(cEdge);
          if (b.id === 'hades') vertColor.setHex(0xff5a1f);
        } else if (c === 10) {
          lat = halfW + 4.5;
          heightOffset = b.id === 'saltlake' ? 2.5 : 8.5;
          vertColor.copy(cEdge);
          if (b.id === 'hades') vertColor.setHex(0xff5a1f);
        } else if (c === 11) {
          lat = halfW + 14;
          heightOffset = wallStepR;
          vertColor.copy(cCliff);
        } else if (c === 12) {
          lat = halfW + 36;
          heightOffset = wallStepR + 10;
          vertColor.copy(cCliff).multiplyScalar(0.86);
        } else {
          // Driveable road surface: c in [3..9] -> latRatio in [-1..+1]
          const latRatio = (c - 6) / 3;
          lat = latRatio * halfW;
          heightOffset = computeBumpOffset(s.t, latRatio);
          vertColor.copy(cTrack);

          // Hex/comic pattern on Salt Lake & stripes on Start/Finish
          if (b.id === 'saltlake') {
            const tile = (Math.floor(i * 0.5) + c) % 3 === 0;
            if (tile) vertColor.lerp(cSaltLine, 0.28);
          } else if (b.id === 'boulders' && Math.abs(heightOffset) > 0.8) {
            vertColor.lerp(cCliff, 0.35);
          }

          // Track edge border ink/curb stripe
          if (c === 3 || c === 9) {
            vertColor.lerp(cCliff, 0.42);
          }
          // Dashed center lane line + inner lane contrast for speed readability
          if (c === 6 && Math.floor(i / 3) % 2 === 0 && b.id !== 'saltlake') {
            vertColor.lerp(new THREE.Color(0xfff4d6), 0.55);
          }
          if ((c === 4 || c === 8) && Math.floor(i / 2) % 2 === 0) {
            vertColor.multiplyScalar(0.93);
          }
        }

        const wp = new THREE.Vector3()
          .copy(s.pos)
          .addScaledVector(s.right, lat);
        wp.y += heightOffset;

        positions.push(wp.x, wp.y, wp.z);
        colors.push(vertColor.r, vertColor.g, vertColor.b);
        uvs.push(c * 0.42, i * 0.35);
      }
    }

    for (let i = 0; i < N; i++) {
      for (let c = 0; c < cols - 1; c++) {
        const a = i * cols + c;
        const b = (i + 1) * cols + c;
        const d = (i + 1) * cols + (c + 1);
        const e = i * cols + (c + 1);
        // Winding (a, e, b) => right x tangent = +UP normal!
        indices.push(a, e, b);
        indices.push(b, e, d);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();

    const mat = createToonMaterial(0xffffff, { vertexColors: true, map: getTrackDetailTexture() });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.receiveShadow = true;
    this.scene.add(mesh);

    // Crisp Start/Finish checkered strip decal right on the road at t = 0
    const s0 = this.sampleAt(0);
    const startStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(s0.width * 0.96, 7.5),
      new THREE.MeshBasicMaterial({ map: getCheckeredTexture(), polygonOffset: true, polygonOffsetFactor: -2 })
    );
    startStrip.position.copy(s0.pos);
    startStrip.position.y += 0.12;
    startStrip.rotation.x = -Math.PI / 2;
    this.scene.add(startStrip);

    // Hexagonal Moon Salt Lake crisp tile overlay (t in [0.50..0.75])
    const saltPositions = [];
    const saltUvs = [];
    const saltIndices = [];
    const saltStart = Math.floor(N * 0.5);
    const saltEnd = Math.floor(N * 0.68);
    for (let i = saltStart; i <= saltEnd; i++) {
      const s = this.samples[i % N];
      const halfW = s.width * 0.5;
      const pL = s.pos.clone().addScaledVector(s.right, -halfW);
      const pR = s.pos.clone().addScaledVector(s.right, halfW);
      pL.y += 0.14;
      pR.y += 0.14;
      saltPositions.push(pL.x, pL.y, pL.z, pR.x, pR.y, pR.z);
      const vCoord = (i - saltStart) * 0.45;
      saltUvs.push(0, vCoord, 2.2, vCoord);
      if (i < saltEnd) {
        const base = (i - saltStart) * 2;
        saltIndices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
      }
    }
    const saltGeom = new THREE.BufferGeometry();
    saltGeom.setAttribute('position', new THREE.Float32BufferAttribute(saltPositions, 3));
    saltGeom.setAttribute('uv', new THREE.Float32BufferAttribute(saltUvs, 2));
    saltGeom.setIndex(saltIndices);
    saltGeom.computeVertexNormals();
    const saltMesh = new THREE.Mesh(
      saltGeom,
      createToonMaterial(0xffffff, { map: getSaltHexTexture() })
    );
    saltMesh.receiveShadow = true;
    this.scene.add(saltMesh);

    // Crisp comic ink lines along canyon ridges & road curbs (Red Scarf aesthetic!)
    const edgeGeom = new THREE.EdgesGeometry(geom, 24);
    const edgeMat = new THREE.LineBasicMaterial({ color: 0x1e1614, transparent: true, opacity: 0.72 });
    const edgeLines = new THREE.LineSegments(edgeGeom, edgeMat);
    this.scene.add(edgeLines);

    // Add outer desert floor plane so there are never empty voids below canyon
    const floorGeom = new THREE.PlaneGeometry(7200, 7200);
    floorGeom.rotateX(-Math.PI / 2);
    const floorMesh = new THREE.Mesh(floorGeom, createToonMaterial(0xc97b52));
    floorMesh.position.set(100, -18, 150);
    this.scene.add(floorMesh);
  }

  _buildEnvironmentProps() {
    const brickTex = getStoneBrickTexture();
    const stoneMat = createToonMaterial(0xe0a070, { map: brickTex });
    const darkStoneMat = createToonMaterial(0xb26b48, { map: brickTex });
    const saltPillarMat = createToonMaterial(0x7c8cb8);
    const ruinMat = createToonMaterial(0xd4a97c, { map: brickTex });
    const goldMat = createToonMaterial(0xf0b849);
    const cyanMat = new THREE.MeshBasicMaterial({ color: 0x3ef0ff });
    const woodMat = createToonMaterial(0x8a5a38);
    const clothMats = [0xe64b35, 0x2596be, 0xf6c945].map((c) => createToonMaterial(c));
    const leafMat = createToonMaterial(0x3f9a52);
    const mesaMat = createToonMaterial(0xc4764a, { map: brickTex });

    const shadowAll = (obj) => obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

    // 0. Grandstand bleachers + canopies + banners flanking Start/Finish straight
    for (const side of [-1, 1]) {
      const gs = this.sampleAt(0.0);
      const stand = new THREE.Group();
      stand.position.copy(gs.pos).addScaledVector(gs.right, side * (gs.width * 0.5 + 16));
      stand.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      for (let tier = 0; tier < 4; tier++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(46, 2.2, 5), ruinMat);
        step.position.set(0, 1.1 + tier * 2.2, tier * 4.2);
        addInkOutline(step, 0.2);
        stand.add(step);
        for (let k = 0; k < 9; k++) {
          const fan = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.8, 1.4), clothMats[(k + tier) % 3]);
          fan.position.set(-20 + k * 5, 3.0 + tier * 2.2, tier * 4.2);
          stand.add(fan);
        }
      }
      for (let c = 0; c < 3; c++) {
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(14, 0.6, 16), clothMats[c]);
        canopy.position.set(-15 + c * 15, 15.5, 6);
        addInkOutline(canopy, 0.12);
        stand.add(canopy);
        for (const px of [-6, 6]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 14, 6), woodMat);
          post.position.set(-15 + c * 15 + px, 8.2, 13);
          stand.add(post);
        }
      }
      shadowAll(stand);
      this.scene.add(stand);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 26, 6), woodMat);
      pole.position.copy(gs.pos).addScaledVector(gs.right, side * (gs.width * 0.5 + 6));
      pole.position.y += 13;
      const flag = new THREE.Mesh(new THREE.BoxGeometry(9, 5, 0.25), clothMats[side > 0 ? 0 : 1]);
      flag.position.copy(pole.position).addScaledVector(gs.right, -side * 4.5);
      flag.position.y += 9;
      addInkOutline(flag, 0.1);
      this.scene.add(pole, flag);
      this.animatedProps.push({ mesh: flag, type: 'wave', speed: 3 + side });
    }

    // 1. Start/Finish Grandstand Arch at t = 0
    {
      const s0 = this.sampleAt(0);
      const arch = new THREE.Group();
      arch.position.copy(s0.pos);
      const lookTarget = new THREE.Vector3().copy(s0.pos).add(s0.tangent);
      arch.lookAt(lookTarget);

      const pLeft = new THREE.Mesh(new THREE.BoxGeometry(5, 22, 5), ruinMat);
      pLeft.position.set(-s0.width * 0.56, 11, 0);
      addInkOutline(pLeft, 0.25);

      const pRight = new THREE.Mesh(new THREE.BoxGeometry(5, 22, 5), ruinMat);
      pRight.position.set(s0.width * 0.56, 11, 0);
      addInkOutline(pRight, 0.25);

      const cross = new THREE.Mesh(new THREE.BoxGeometry(s0.width * 1.24, 5, 5), goldMat);
      cross.position.set(0, 21, 0);
      addInkOutline(cross, 0.25);

      const banner = new THREE.Mesh(new THREE.BoxGeometry(18, 2.8, 1.5), createToonMaterial(0xe64b35));
      banner.position.set(0, 17.5, 0);
      addInkOutline(banner, 0.18);

      arch.add(pLeft, pRight, cross, banner);
      arch.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      this.scene.add(arch);
    }

    // 2. Colossal Desert Statues (homage to Red Scarf Stage 1!)
    const placeStatue = (t, sideSign, scale = 1) => {
      const s = this.sampleAt(t);
      const g = new THREE.Group();
      const offset = (s.width * 0.5 + 24) * sideSign;
      g.position.copy(s.pos).addScaledVector(s.right, offset);
      g.position.y += 4;
      g.lookAt(s.pos.x, g.position.y, s.pos.z);

      const head = new THREE.Mesh(new THREE.BoxGeometry(16 * scale, 22 * scale, 14 * scale), stoneMat);
      head.position.y = 11 * scale;
      addInkOutline(head, 0.45);

      const crown = new THREE.Mesh(new THREE.BoxGeometry(19 * scale, 5 * scale, 16 * scale), darkStoneMat);
      crown.position.y = 22 * scale;
      addInkOutline(crown, 0.45);

      const brow = new THREE.Mesh(new THREE.BoxGeometry(14 * scale, 3.5 * scale, 3 * scale), darkStoneMat);
      brow.position.set(0, 14 * scale, 7.5 * scale);
      addInkOutline(brow, 0.35);

      const eyeL = new THREE.Mesh(new THREE.BoxGeometry(3 * scale, 2.5 * scale, 1.5 * scale), cyanMat);
      eyeL.position.set(-4 * scale, 11 * scale, 7.5 * scale);
      const eyeR = eyeL.clone();
      eyeR.position.x = 4 * scale;

      const base = new THREE.Mesh(new THREE.BoxGeometry(26 * scale, 7 * scale, 22 * scale), darkStoneMat);
      base.position.y = -2 * scale;
      addInkOutline(base, 0.4);
      const base2 = new THREE.Mesh(new THREE.BoxGeometry(21 * scale, 5 * scale, 18 * scale), stoneMat);
      base2.position.y = 3 * scale;
      addInkOutline(base2, 0.4);
      head.position.y = 17 * scale;
      crown.position.y = 28 * scale;
      brow.position.set(0, 20 * scale, 7.5 * scale);
      eyeL.position.set(-4 * scale, 17 * scale, 7.6 * scale);
      eyeR.position.set(4 * scale, 17 * scale, 7.6 * scale);
      const shoulderL = new THREE.Mesh(new THREE.BoxGeometry(7 * scale, 6 * scale, 10 * scale), stoneMat);
      shoulderL.position.set(-12 * scale, 9 * scale, 0);
      addInkOutline(shoulderL, 0.35);
      const shoulderR = shoulderL.clone();
      shoulderR.position.x = 12 * scale;
      const nose = new THREE.Mesh(new THREE.BoxGeometry(3 * scale, 7 * scale, 4 * scale), darkStoneMat);
      nose.position.set(0, 15 * scale, 8.5 * scale);
      addInkOutline(nose, 0.3);
      g.add(base, base2, shoulderL, shoulderR, nose);
      for (let r = 0; r < 4; r++) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry((1.6 + (r % 3)) * scale * 0.9, 0), darkStoneMat);
        rock.position.set((r - 1.5) * 8 * scale, -4 * scale, 14 * scale + (r % 2) * 5);
        addInkOutline(rock, 0.2);
        g.add(rock);
      }
      const gear = new THREE.Mesh(new THREE.TorusGeometry(7 * scale, 1.5 * scale, 6, 12), goldMat);
      gear.position.set(sideSign * -22 * scale, 4 * scale, 4);
      gear.rotation.y = Math.PI / 2;
      addInkOutline(gear, 0.25);
      g.add(gear);
      g.add(head, crown, brow, eyeL, eyeR);
      g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      this.scene.add(g);
    };
    placeStatue(0.06, -1, 1.35);
    placeStatue(0.11, 1, 1.55);
    placeStatue(0.20, -1, 1.2);

    // 3. Overhead Stone Arches (Colossus Canyon & Dry Canal Aqueduct)
    const archPositions = [0.03, 0.06, 0.09, 0.13, 0.15, 0.37, 0.41, 0.45, 0.86, 0.88, 0.90, 0.92, 0.95, 0.97];
    for (const t of archPositions) {
      const s = this.sampleAt(t);
      const g = new THREE.Group();
      g.position.copy(s.pos);
      g.lookAt(new THREE.Vector3().copy(s.pos).add(s.tangent));

      const halfW = s.width * 0.54;
      const colL = new THREE.Mesh(new THREE.BoxGeometry(4, 18, 4), ruinMat);
      colL.position.set(-halfW, 9, 0);
      addInkOutline(colL, 0.25);

      const colR = new THREE.Mesh(new THREE.BoxGeometry(4, 18, 4), ruinMat);
      colR.position.set(halfW, 9, 0);
      addInkOutline(colR, 0.25);

      const top = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 6, 4.5, 5), ruinMat);
      top.position.set(0, 18, 0);
      addInkOutline(top, 0.25);

      // Decorative gear/wheel in Aqueduct like Red Scarf Stage 3
      if (t > 0.75) {
        const gear = new THREE.Mesh(new THREE.TorusGeometry(6, 1.1, 6, 12), goldMat);
        gear.position.set(halfW + 3, 14, 0);
        addInkOutline(gear, 0.25);
        g.add(gear);
        this.animatedProps.push({ mesh: gear, type: 'spinZ', speed: 0.7 });
      }

      g.add(colL, colR, top);
      g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      this.scene.add(g);
    }

    // 4. Hoodoo Rock Pillars (Boulder Rapids)
    for (let i = 0; i < 24; i++) {
      const t = 0.18 + (i / 24) * 0.15;
      const s = this.sampleAt(t);
      const side = i % 2 === 0 ? 1 : -1;
      const dist = s.width * 0.5 + 8 + (i % 3) * 7;

      const g = new THREE.Group();
      g.position.copy(s.pos).addScaledVector(s.right, side * dist);

      const h = 14 + (i % 4) * 5;
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.8, h, 7), stoneMat);
      stalk.position.y = h * 0.5;
      addInkOutline(stalk, 0.24);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 4.5, 3.5, 7), darkStoneMat);
      cap.position.y = h + 1.5;
      addInkOutline(cap, 0.24);

      g.add(stalk, cap);
      this.scene.add(g);
    }

    // 5. Salt Lake Crystal Spires
    for (let i = 0; i < 14; i++) {
      const t = 0.51 + (i / 14) * 0.16;
      const s = this.sampleAt(t);
      const side = i % 2 === 0 ? -1 : 1;
      const dist = s.width * 0.5 + 11 + (i % 3) * 8;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(4.5, 22 + (i % 3) * 8, 5), saltPillarMat);
      spire.position.copy(s.pos).addScaledVector(s.right, side * dist);
      spire.position.y += 9;
      addInkOutline(spire, 0.28);
      this.scene.add(spire);
    }

    // 6. Windmills, palm oases, and distant mesas for scenery depth
    for (const t of [0.04, 0.13, 0.23, 0.30, 0.40, 0.47]) {
      const s = this.sampleAt(t);
      const side = t < 0.3 ? 1 : -1;
      const wm = new THREE.Group();
      wm.position.copy(s.pos).addScaledVector(s.right, side * (s.width * 0.5 + 40));
      wm.position.y += 6;
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 4.2, 20, 8), ruinMat);
      tower.position.y = 10;
      addInkOutline(tower, 0.25);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(4.2, 4.5, 8), darkStoneMat);
      roof.position.y = 22;
      addInkOutline(roof, 0.25);
      const hub = new THREE.Group();
      hub.position.set(0, 18, 4.6);
      for (let b = 0; b < 4; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(2.6, 15, 0.3), clothMats[b % 3]);
        blade.position.y = 7.5;
        const arm = new THREE.Group();
        arm.rotation.z = (b / 4) * Math.PI * 2;
        arm.add(blade);
        hub.add(arm);
      }
      wm.add(tower, roof, hub);
      wm.rotation.y = Math.atan2(-side, 0) + (side > 0 ? Math.PI : 0) * 0;
      wm.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      shadowAll(wm);
      this.scene.add(wm);
      this.animatedProps.push({ mesh: hub, type: 'spinZ', speed: 1.1 });
    }

    for (const t of [0.02, 0.10, 0.34, 0.49, 0.52, 0.74, 0.97]) {
      const s = this.sampleAt(t);
      const side = (Math.floor(t * 100) % 2 === 0) ? -1 : 1;
      const oasis = new THREE.Group();
      oasis.position.copy(s.pos).addScaledVector(s.right, side * (s.width * 0.5 + 18));
      oasis.position.y += 8.6;
      const pool = new THREE.Mesh(
        new THREE.CylinderGeometry(5.5, 5.8, 0.3, 14),
        new THREE.MeshBasicMaterial({ color: 0x2fd6d0 })
      );
      pool.position.y = 0.2;
      addInkOutline(pool, 0.12);
      oasis.add(pool);
      for (let p = 0; p < 3; p++) {
        const a = p * 2.1;
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 9 + p, 6), woodMat);
        trunk.position.set(Math.cos(a) * 5, 4.5 + p * 0.5, Math.sin(a) * 5);
        trunk.rotation.z = 0.15 * (p - 1);
        addInkOutline(trunk, 0.1);
        oasis.add(trunk);
        for (let f = 0; f < 5; f++) {
          const frond = new THREE.Mesh(new THREE.ConeGeometry(0.9, 6.5, 4), leafMat);
          frond.position.set(Math.cos(a) * 5, 9.5 + p, Math.sin(a) * 5);
          frond.rotation.z = Math.PI / 2 - 0.35;
          frond.rotation.y = (f / 5) * Math.PI * 2;
          frond.translateY(3);
          addInkOutline(frond, 0.08);
          oasis.add(frond);
        }
      }
      shadowAll(oasis);
      this.scene.add(oasis);
    }

    for (let m = 0; m < 22; m++) {
      const ang = (m / 22) * Math.PI * 2 + (m % 3) * 0.07;
      const rad = 1750 + (m % 4) * 170;
      const mesa = new THREE.Group();
      mesa.position.set(100 + Math.cos(ang) * rad, -18, 150 + Math.sin(ang) * rad);
      const h = 60 + (m % 5) * 28;
      const w = 70 + (m % 3) * 30;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.7, w, h, 7), mesaMat);
      body.position.y = h * 0.5;
      addInkOutline(body, 1.2);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.78, w * 0.7, 9, 7), darkStoneMat);
      cap.position.y = h + 3;
      addInkOutline(cap, 1.0);
      mesa.add(body, cap);
      this.scene.add(mesa);
    }

    // 7. Blue Energy Boost / Repair Rings from layout
    for (const item of this.layout.boostGates || []) {
      const t = item.t;
      const latRatio = item.lat ?? 0;
      const s = this.sampleAt(t);
      const lat = latRatio * s.width * 0.5;
      const ringPos = new THREE.Vector3().copy(s.pos).addScaledVector(s.right, lat);
      ringPos.y += computeBumpOffset(t, latRatio) + 3.8;

      const ringMesh = new THREE.Mesh(
        new THREE.TorusGeometry(5.4, 0.55, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0x2de1fc })
      );
      ringMesh.position.copy(ringPos);
      ringMesh.lookAt(new THREE.Vector3().copy(ringPos).add(s.tangent));
      addInkOutline(ringMesh, 0.14);
      this.scene.add(ringMesh);

      const ringInner = new THREE.Mesh(
        new THREE.TorusGeometry(3.7, 0.3, 8, 20),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      ringInner.position.copy(ringPos);
      ringInner.lookAt(new THREE.Vector3().copy(ringPos).add(s.tangent));
      this.scene.add(ringInner);

      // Chevron speed pad painted on the road beneath the gate
      const pad = new THREE.Mesh(
        new THREE.PlaneGeometry(9, 12),
        new THREE.MeshBasicMaterial({ map: getHazardStripeTexture(), transparent: true, opacity: 0.85 })
      );
      pad.position.copy(ringPos);
      pad.position.y -= 3.55;
      pad.rotation.order = 'YXZ';
      pad.rotation.x = -Math.PI / 2;
      pad.rotation.y = Math.atan2(-s.tangent.x, -s.tangent.z);
      this.scene.add(pad);

      this.boostGates.push({
        t,
        pos: ringPos,
        radius: 5.8,
        mesh: ringMesh,
        inner: ringInner,
      });
    }
  }

  _buildPickupsAndTraps() {
    // 1. Reward Cards from layout
    const cardGeom = new THREE.BoxGeometry(3.2, 4.0, 0.35);
    const beaconGeom = new THREE.CylinderGeometry(0.5, 1.5, 15, 10, 1, true);
    const haloGeom = new THREE.TorusGeometry(2.9, 0.15, 8, 28);
    const edgeMat = createToonMaterial(0xf6c945, { emissive: 0xf6c945, emissiveIntensity: 0.5 });

    (this.layout.pickups || []).forEach((item, idx) => {
      const t = item.t;
      const latRatio = item.lat ?? 0;
      const s = this.sampleAt(t);
      const cardId =
        item.cardId && item.cardId !== 'random'
          ? item.cardId
          : CARD_KEYS[idx % CARD_KEYS.length];
      const colorMap = {
        hyperboost: 0xff7b29,
        shield: 0x2dc7ff,
        rocket: 0xe63946,
        repair: 0x34c759,
        dropmine: 0xd946ef,
        siphon: 0xfacc15,
      };
      const faceMat = new THREE.MeshBasicMaterial({ map: getCardFaceTexture(cardId) });
      const cardMesh = new THREE.Mesh(cardGeom, [edgeMat, edgeMat, edgeMat, edgeMat, faceMat, faceMat]);
      addInkOutline(cardMesh, 0.12);

      const haloMesh = new THREE.Mesh(
        haloGeom,
        new THREE.MeshBasicMaterial({ color: colorMap[cardId] || 0xffcc33 })
      );
      haloMesh.rotation.x = Math.PI / 2.4;

      const beacon = new THREE.Mesh(
        beaconGeom,
        new THREE.MeshBasicMaterial({
          color: colorMap[cardId] || 0xffcc33,
          transparent: true,
          opacity: 0.28,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      beacon.position.y = 6.5;

      const mesh = new THREE.Group();
      mesh.add(cardMesh, haloMesh, beacon);

      const pos = new THREE.Vector3()
        .copy(s.pos)
        .addScaledVector(s.right, latRatio * s.width * 0.5);
      pos.y += computeBumpOffset(t, latRatio) + 3.3;
      mesh.position.copy(pos);
      this.scene.add(mesh);

      this.pickups.push({
        id: `card_${idx}`,
        t,
        pos,
        baseY: pos.y,
        cardId,
        mesh,
        cardMesh,
        haloMesh,
        cooldown: 0,
      });
    });

    // 2. Ammo Reload Depots from layout
    const ammoTex = getAmmoDepotTexture();
    const ammoPadMat = new THREE.MeshBasicMaterial({ map: ammoTex, polygonOffset: true, polygonOffsetFactor: -2 });
    const ammoCrateMat = createToonMaterial(0x34c759, { map: ammoTex, emissive: 0x1e7e34, emissiveIntensity: 0.35 });
    for (const item of this.layout.ammoDepots || []) {
      const t = item.t;
      const latRatio = item.lat ?? 0;
      const s = this.sampleAt(t);
      const pos = new THREE.Vector3().copy(s.pos).addScaledVector(s.right, latRatio * s.width * 0.5);
      pos.y += computeBumpOffset(t, latRatio) + 0.25;

      const g = new THREE.Group();
      g.position.copy(pos);

      const pad = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 9.5), ammoPadMat);
      pad.rotation.order = 'YXZ';
      pad.rotation.x = -Math.PI / 2;
      pad.rotation.y = Math.atan2(-s.tangent.x, -s.tangent.z);
      g.add(pad);

      const crate = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.8, 2.8), ammoCrateMat);
      crate.position.y = 3.2;
      addInkOutline(crate, 0.12);
      g.add(crate);

      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.6, 1.8, 16, 10, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x34c759, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide })
      );
      beacon.position.y = 8;
      g.add(beacon);

      this.scene.add(g);
      this.ammoDepots.push({
        t,
        pos,
        crate,
        radius: 6.2,
        cooldown: 0,
      });
    }

    // Track Traps: Proximity Mines, Oil Slicks, Laser Gates, Heat Geysers
    const addMine = (t, latRatio) => {
      const s = this.sampleAt(t);
      const pos = new THREE.Vector3().copy(s.pos).addScaledVector(s.right, latRatio * s.width * 0.5);
      pos.y += computeBumpOffset(t, latRatio) + 1.5;

      const g = new THREE.Group();
      const mineBody = new THREE.Mesh(
        new THREE.SphereGeometry(1.45, 12, 10),
        createToonMaterial(0x3a3640, { emissive: 0x220008, emissiveIntensity: 0.4 })
      );
      addInkOutline(mineBody, 0.14);
      g.add(mineBody);
      const spikeMat = createToonMaterial(0xff2a3c, { emissive: 0xff1122, emissiveIntensity: 0.7 });
      const dirs = [
        [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
        [0.7, 0.7, 0], [-0.7, 0.7, 0], [0, 0.7, 0.7], [0, 0.7, -0.7],
      ];
      for (const d of dirs) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.3, 6), spikeMat);
        const v = new THREE.Vector3(...d).normalize();
        spike.position.copy(v).multiplyScalar(1.85);
        spike.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v);
        g.add(spike);
      }
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffee55 }));
      beacon.position.y = 2.3;
      g.add(beacon);
      const ring = new THREE.Mesh(
        new THREE.PlaneGeometry(8, 8),
        new THREE.MeshBasicMaterial({ map: getDangerRingTexture(), transparent: true, depthWrite: false })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -1.3;
      g.add(ring);
      g.position.copy(pos);
      this.scene.add(g);

      this.traps.push({
        type: 'mine',
        t,
        pos,
        radius: 3.6,
        mesh: g,
        cooldown: 0,
      });
    };

    const addOilSlick = (t, latRatio, radius = 6.4) => {
      const s = this.sampleAt(t);
      const pos = new THREE.Vector3().copy(s.pos).addScaledVector(s.right, latRatio * s.width * 0.5);
      pos.y += computeBumpOffset(t, latRatio) + 0.2;

      const slick = new THREE.Mesh(
        new THREE.PlaneGeometry(radius * 2.2, radius * 2.2),
        new THREE.MeshBasicMaterial({ map: getOilSlickTexture(), transparent: true, depthWrite: false })
      );
      slick.rotation.x = -Math.PI / 2;
      slick.position.copy(pos);
      this.scene.add(slick);

      // Hazard-striped warning barrels at the puddle edge
      for (const sx of [-1, 1]) {
        const barrel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.9, 0.9, 2.2, 8),
          createToonMaterial(0xffffff, { map: getHazardStripeTexture() })
        );
        barrel.position.copy(pos).addScaledVector(s.right, sx * (radius + 1.4));
        barrel.position.y += 1.1;
        addInkOutline(barrel, 0.08);
        this.scene.add(barrel);
      }

      this.traps.push({
        type: 'oil',
        t,
        pos,
        radius,
        mesh: slick,
        cooldown: 0,
      });
    };

    const addLaserGate = (t) => {
      const s = this.sampleAt(t);
      const g = new THREE.Group();
      g.position.copy(s.pos);
      g.lookAt(new THREE.Vector3().copy(s.pos).add(s.tangent));

      const halfSpan = s.width * 0.5;
      const pylonMat = createToonMaterial(0x6c6a74, { map: getStoneBrickTexture() });
      for (const sx of [-1, 1]) {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(3, 8, 3), pylonMat);
        pylon.position.set(sx * (halfSpan - 1), 4, 0);
        addInkOutline(pylon, 0.14);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff2a3c }));
        lamp.position.set(sx * (halfSpan - 1), 8.8, 0);
        g.add(pylon, lamp);
      }

      const hazard = new THREE.Mesh(
        new THREE.PlaneGeometry(s.width * 0.92, 1.8),
        new THREE.MeshBasicMaterial({ map: getHazardStripeTexture(), transparent: true, opacity: 0.9 })
      );
      hazard.rotation.x = -Math.PI / 2;
      hazard.position.y = 0.4;
      g.add(hazard);

      // Sliding half-track laser: 60% of the road is always open to dodge through!
      const beamWidth = s.width * 0.4;
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(s.width * 0.96, 0.6, 0.6),
        createToonMaterial(0x6c6a74)
      );
      rail.position.y = 8.2;
      addInkOutline(rail, 0.1);
      g.add(rail);

      const beam = new THREE.Group();
      const outer = new THREE.Mesh(
        new THREE.CylinderGeometry(0.6, 0.6, beamWidth, 8),
        new THREE.MeshBasicMaterial({ color: 0xff2a55, transparent: true, opacity: 0.85 })
      );
      outer.rotation.z = Math.PI / 2;
      const core = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, beamWidth, 6),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      core.rotation.z = Math.PI / 2;
      beam.add(outer, core);
      for (const ex of [-1, 1]) {
        const emitter = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffee55 }));
        emitter.position.x = ex * (beamWidth * 0.5 + 0.4);
        beam.add(emitter);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 5.4, 6), createToonMaterial(0x6c6a74));
        post.position.set(ex * (beamWidth * 0.5 + 0.4), 3.0, 0);
        beam.add(post);
      }
      beam.position.y = 2.8;
      g.add(beam);
      this.scene.add(g);

      this.traps.push({
        type: 'laser',
        t,
        pos: s.pos.clone(),
        halfWidth: s.width * 0.46,
        tangent: s.tangent.clone(),
        right: s.right.clone(),
        mesh: g,
        beam,
        beamHalfW: beamWidth * 0.5,
        slideAmp: s.width * 0.25,
        currentLat: 0,
        phase: t * 25,
        active: true,
        cooldown: 0,
      });
    };

    const addGeyser = (t, latRatio) => {
      const s = this.sampleAt(t);
      const pos = new THREE.Vector3().copy(s.pos).addScaledVector(s.right, latRatio * s.width * 0.5);
      pos.y += computeBumpOffset(t, latRatio) + 0.25;

      const g = new THREE.Group();
      g.position.copy(pos);
      const vent = new THREE.Mesh(
        new THREE.CylinderGeometry(3.2, 4.6, 1.3, 10),
        createToonMaterial(0x6e3b28)
      );
      vent.position.y = 0.4;
      addInkOutline(vent, 0.18);
      const magma = new THREE.Mesh(
        new THREE.CylinderGeometry(2.3, 2.3, 0.3, 10),
        new THREE.MeshBasicMaterial({ color: 0xff7a1a })
      );
      magma.position.y = 1.1;
      const ringDecal = new THREE.Mesh(
        new THREE.PlaneGeometry(10, 10),
        new THREE.MeshBasicMaterial({ map: getDangerRingTexture(), transparent: true, depthWrite: false })
      );
      ringDecal.rotation.x = -Math.PI / 2;
      ringDecal.position.y = -0.1;
      const plume = new THREE.Group();
      const plumeOuter = new THREE.Mesh(
        new THREE.ConeGeometry(3.0, 18, 10, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false })
      );
      plumeOuter.position.y = 9;
      const plumeInner = new THREE.Mesh(
        new THREE.ConeGeometry(1.6, 15, 8, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xffe36b, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
      );
      plumeInner.position.y = 7.5;
      plume.add(plumeOuter, plumeInner);
      g.add(vent, magma, ringDecal, plume);
      this.scene.add(g);

      this.traps.push({
        type: 'geyser',
        t,
        pos,
        radius: 4.2,
        mesh: g,
        plume,
        phase: t * 30,
        erupting: false,
        cooldown: 0,
      });
    };

    const addBarrier = (t, latRatio) => {
      const s = this.sampleAt(t);
      const pos = new THREE.Vector3().copy(s.pos).addScaledVector(s.right, latRatio * s.width * 0.5);
      pos.y += computeBumpOffset(t, latRatio) + 1.8;

      const g = new THREE.Group();
      g.position.copy(pos);
      g.lookAt(new THREE.Vector3().copy(pos).add(s.tangent));

      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(7.2, 3.6, 2.4),
        createToonMaterial(0xffffff, { map: getBarrierTexture() })
      );
      wall.castShadow = true;
      wall.receiveShadow = true;
      addInkOutline(wall, 0.14);
      g.add(wall);

      // Warning top beacons on barrier corners
      for (const sx of [-2.8, 2.8]) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.8, 6), new THREE.MeshBasicMaterial({ color: 0xffaa2b }));
        cap.position.set(sx, 2.1, 0);
        g.add(cap);
      }
      this.scene.add(g);

      this.traps.push({
        type: 'barrier',
        t,
        pos,
        radius: 4.5,
        mesh: g,
        cooldown: 0,
      });
    };

    // Instantiate traps from layout (editable in editor.html!)
    for (const item of this.layout.traps || []) {
      const lat = item.lat ?? 0;
      if (item.type === 'barrier') addBarrier(item.t, lat);
      else if (item.type === 'mine') addMine(item.t, lat);
      else if (item.type === 'oil') addOilSlick(item.t, lat, 6.6);
      else if (item.type === 'laser') addLaserGate(item.t);
      else if (item.type === 'geyser') addGeyser(item.t, lat);
    }
  }

  /**
   * Allows players to dynamically drop an oil slick or shock mine behind them!
   */
  spawnDynamicTrap(type, pos, t) {
    const g = new THREE.Group();
    g.position.copy(pos);
    let mesh;
    if (type === 'mine') {
      mesh = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.SphereGeometry(1.45, 12, 10),
        createToonMaterial(0x4b2a66, { emissive: 0xd946ef, emissiveIntensity: 0.6 })
      );
      addInkOutline(body, 0.14);
      mesh.add(body);
      const spikeMat = createToonMaterial(0xd946ef, { emissive: 0xd946ef, emissiveIntensity: 0.8 });
      for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1], [0.7, 0.7, 0], [-0.7, 0.7, 0]]) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.3, 6), spikeMat);
        const v = new THREE.Vector3(...d).normalize();
        spike.position.copy(v).multiplyScalar(1.85);
        spike.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v);
        mesh.add(spike);
      }
      const ring = new THREE.Mesh(
        new THREE.PlaneGeometry(8, 8),
        new THREE.MeshBasicMaterial({ map: getDangerRingTexture(), transparent: true, depthWrite: false })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -1.3;
      mesh.add(ring);
      g.position.y += 1.4;
    } else {
      mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 14),
        new THREE.MeshBasicMaterial({ map: getOilSlickTexture(), transparent: true, depthWrite: false })
      );
      mesh.rotation.x = -Math.PI / 2;
      g.position.y += 0.2;
    }
    g.add(mesh);
    this.scene.add(g);

    const trap = {
      type,
      t,
      pos: g.position.clone(),
      radius: type === 'mine' ? 3.6 : 5.4,
      mesh: g,
      cooldown: 0.8, // brief grace period so dropper doesn't self-hit
      dynamicTTL: 22,
    };
    this.traps.push(trap);
    return trap;
  }

  update(dt, elapsed) {
    // Animate pickups
    for (const p of this.pickups) {
      if (p.cooldown > 0) {
        p.cooldown -= dt;
        p.mesh.visible = false;
      } else {
        p.mesh.visible = true;
        if (p.cardMesh) {
          p.cardMesh.rotation.y += dt * 2.0;
          p.haloMesh.rotation.z += dt * 2.6;
          p.haloMesh.scale.setScalar(1 + Math.sin(elapsed * 4 + p.t * 30) * 0.08);
        } else {
          p.mesh.rotation.y += dt * 2.1;
        }
        p.mesh.position.y = p.baseY + Math.sin(elapsed * 3.2 + p.t * 40) * 0.5;
      }
    }

    // Animate boost rings
    for (const g of this.boostGates) {
      g.mesh.rotation.z += dt * 1.8;
      if (g.inner) g.inner.rotation.z -= dt * 2.6;
    }

    // Animate ammo depot crates
    for (const ad of this.ammoDepots) {
      if (ad.cooldown > 0) {
        ad.cooldown -= dt;
        ad.crate.visible = false;
      } else {
        ad.crate.visible = true;
        ad.crate.rotation.y += dt * 1.9;
        ad.crate.position.y = 3.2 + Math.sin(elapsed * 3.4 + ad.t * 30) * 0.45;
      }
    }

    // Animate props
    for (const ap of this.animatedProps) {
      if (ap.type === 'spinZ') ap.mesh.rotation.z += dt * ap.speed;
      else if (ap.type === 'wave') ap.mesh.rotation.y = Math.sin(elapsed * ap.speed) * 0.25;
    }

    // Update traps (lasers toggle, geysers erupt, dynamic traps expire)
    for (let i = this.traps.length - 1; i >= 0; i--) {
      const tr = this.traps[i];
      if (tr.cooldown > 0) tr.cooldown -= dt;

      if (tr.dynamicTTL !== undefined) {
        tr.dynamicTTL -= dt;
        if (tr.dynamicTTL <= 0) {
          this.scene.remove(tr.mesh);
          this.traps.splice(i, 1);
          continue;
        }
      }

      if (tr.type === 'mine') {
        tr.mesh.visible = tr.cooldown <= 0;
        tr.mesh.rotation.y += dt * 2.5;
        tr.mesh.scale.setScalar(1 + Math.sin(elapsed * 8) * 0.08);
      } else if (tr.type === 'laser') {
        tr.active = true;
        tr.beam.visible = true;
        // g.lookAt(+tangent) makes local +X = -right, so negate for world lateral offset
        tr.currentLat = Math.sin(elapsed * 1.35 + tr.phase) * tr.slideAmp;
        tr.beam.position.x = -tr.currentLat;
      } else if (tr.type === 'geyser') {
        const cycle = Math.sin(elapsed * 1.9 + tr.phase);
        tr.erupting = cycle > 0.25;
        tr.plume.visible = tr.erupting;
        if (tr.erupting) {
          tr.plume.scale.set(1 + Math.sin(elapsed * 20) * 0.15, 0.9 + cycle * 0.4, 1);
        }
      }
    }
  }
}
