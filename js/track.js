import * as THREE from 'three';
import { BIOMES, CARD_KEYS, TRACK_CONFIG } from './config.js';
import { addInkOutline, createToonMaterial } from './toon.js';
import { getCheckeredTexture, getSaltHexTexture, getTrackDetailTexture } from './textures.js';

// Closed-loop control points inspired by Boonta Eve Canyon & Red Scarf biomes
const CONTROL_POINTS = [
  new THREE.Vector3(0, 0, 0),       // Start/Finish straight
  new THREE.Vector3(0, 0, -240),    // Colossus Canyon entrance
  new THREE.Vector3(90, 5, -470),
  new THREE.Vector3(300, 14, -610),
  new THREE.Vector3(520, 22, -480), // Boulder Rapids begins
  new THREE.Vector3(640, 28, -230),
  new THREE.Vector3(510, 16, 20),
  new THREE.Vector3(670, 12, 240),
  new THREE.Vector3(530, 2, 470),   // Moon Salt Lake begins
  new THREE.Vector3(260, -6, 600),
  new THREE.Vector3(-40, -6, 630),
  new THREE.Vector3(-310, -6, 560),
  new THREE.Vector3(-430, -2, 360), // Dry Canal Ruins begins
  new THREE.Vector3(-310, 4, 190),
  new THREE.Vector3(-120, 2, 160),
  new THREE.Vector3(0, 0, 125),
];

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
  const rampCenters = [0.18, 0.42, 0.87];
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

    // Dynamic world entities along the track
    this.pickups = [];
    this.traps = [];
    this.boostGates = [];
    this.animatedProps = [];

    this._buildSamples();
    this._buildTrackMesh();
    this._buildEnvironmentProps();
    this._buildPickupsAndTraps();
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
      if (t > 0.96 || t < 0.05) width = 40;
      else if (biome.id === 'saltlake') width = 52;
      else if (biome.id === 'aqueduct') width = 28;
      else if (biome.id === 'boulders') width = 36;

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
        } else if (c === 10) {
          lat = halfW + 4.5;
          heightOffset = b.id === 'saltlake' ? 2.5 : 8.5;
          vertColor.copy(cEdge);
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
    const saltEnd = Math.floor(N * 0.75);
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
    const floorGeom = new THREE.PlaneGeometry(3600, 3600);
    floorGeom.rotateX(-Math.PI / 2);
    const floorMesh = new THREE.Mesh(floorGeom, createToonMaterial(0xc97b52));
    floorMesh.position.set(120, -14, 0);
    this.scene.add(floorMesh);
  }

  _buildEnvironmentProps() {
    const stoneMat = createToonMaterial(0xd48e61);
    const darkStoneMat = createToonMaterial(0xa76141);
    const saltPillarMat = createToonMaterial(0x7c8cb8);
    const ruinMat = createToonMaterial(0xc99c74);
    const goldMat = createToonMaterial(0xf0b849);
    const cyanMat = new THREE.MeshBasicMaterial({ color: 0x3ef0ff });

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

      g.add(head, crown, brow, eyeL, eyeR);
      this.scene.add(g);
    };
    placeStatue(0.06, -1, 1.35);
    placeStatue(0.11, 1, 1.55);
    placeStatue(0.20, -1, 1.2);

    // 3. Overhead Stone Arches (Colossus Canyon & Dry Canal Aqueduct)
    const archPositions = [0.09, 0.16, 0.77, 0.82, 0.86, 0.91, 0.95];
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
      const t = 0.255 + (i / 24) * 0.235;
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
      const t = 0.52 + (i / 14) * 0.21;
      const s = this.sampleAt(t);
      const side = i % 2 === 0 ? -1 : 1;
      const dist = s.width * 0.5 + 11 + (i % 3) * 8;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(4.5, 22 + (i % 3) * 8, 5), saltPillarMat);
      spire.position.copy(s.pos).addScaledVector(s.right, side * dist);
      spire.position.y += 9;
      addInkOutline(spire, 0.28);
      this.scene.add(spire);
    }

    // 6. Blue Energy Boost / Repair Rings along the track
    const gateT = [0.14, 0.37, 0.62, 0.89];
    for (const t of gateT) {
      const s = this.sampleAt(t);
      const lat = (t === 0.37 ? -7 : t === 0.62 ? 9 : 0);
      const ringPos = new THREE.Vector3().copy(s.pos).addScaledVector(s.right, lat);
      ringPos.y += computeBumpOffset(t, lat / (s.width * 0.5)) + 3.8;

      const ringMesh = new THREE.Mesh(
        new THREE.TorusGeometry(4.2, 0.45, 8, 20),
        new THREE.MeshBasicMaterial({ color: 0x2de1fc })
      );
      ringMesh.position.copy(ringPos);
      ringMesh.lookAt(new THREE.Vector3().copy(ringPos).add(s.tangent));
      addInkOutline(ringMesh, 0.14);
      this.scene.add(ringMesh);

      this.boostGates.push({
        t,
        pos: ringPos,
        radius: 4.9,
        mesh: ringMesh,
      });
    }
  }

  _buildPickupsAndTraps() {
    // Reward Card Rows placed along key sections
    const cardRowsT = [0.08, 0.22, 0.33, 0.46, 0.58, 0.70, 0.81, 0.93];
    const cardGeom = new THREE.BoxGeometry(2.1, 2.8, 0.45);

    cardRowsT.forEach((t, rowIdx) => {
      const s = this.sampleAt(t);
      const lanes = [-0.48, 0, 0.48];
      lanes.forEach((latRatio, laneIdx) => {
        const cardId = CARD_KEYS[(rowIdx * 3 + laneIdx) % CARD_KEYS.length];
        const colorMap = {
          hyperboost: 0xff7b29,
          shield: 0x2dc7ff,
          rocket: 0xe63946,
          repair: 0x34c759,
          dropmine: 0xd946ef,
          siphon: 0xfacc15,
        };
        const mat = createToonMaterial(colorMap[cardId] || 0xffcc33, {
          emissive: colorMap[cardId] || 0xffcc33,
          emissiveIntensity: 0.35,
        });
        const mesh = new THREE.Mesh(cardGeom, mat);
        addInkOutline(mesh, 0.14);

        const pos = new THREE.Vector3()
          .copy(s.pos)
          .addScaledVector(s.right, latRatio * s.width * 0.5);
        pos.y += computeBumpOffset(t, latRatio) + 2.4;
        mesh.position.copy(pos);
        this.scene.add(mesh);

        this.pickups.push({
          id: `card_${rowIdx}_${laneIdx}`,
          t,
          pos,
          baseY: pos.y,
          cardId,
          mesh,
          cooldown: 0,
        });
      });
    });

    // Track Traps: Proximity Mines, Oil Slicks, Laser Gates, Heat Geysers
    const addMine = (t, latRatio) => {
      const s = this.sampleAt(t);
      const pos = new THREE.Vector3().copy(s.pos).addScaledVector(s.right, latRatio * s.width * 0.5);
      pos.y += computeBumpOffset(t, latRatio) + 1.5;

      const g = new THREE.Group();
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.5, 0),
        createToonMaterial(0xff3344, { emissive: 0xff2222, emissiveIntensity: 0.45 })
      );
      addInkOutline(orb, 0.14);
      g.add(orb);
      g.position.copy(pos);
      this.scene.add(g);

      this.traps.push({
        type: 'mine',
        t,
        pos,
        radius: 3.1,
        mesh: g,
        cooldown: 0,
      });
    };

    const addOilSlick = (t, latRatio, radius = 4.8) => {
      const s = this.sampleAt(t);
      const pos = new THREE.Vector3().copy(s.pos).addScaledVector(s.right, latRatio * s.width * 0.5);
      pos.y += computeBumpOffset(t, latRatio) + 0.15;

      const slick = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius * 1.05, 0.18, 12),
        createToonMaterial(0x1f1926, { emissive: 0x3b1d5e, emissiveIntensity: 0.25 })
      );
      addInkOutline(slick, 0.14);
      slick.position.copy(pos);
      this.scene.add(slick);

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

      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.45, s.width * 0.85, 8),
        new THREE.MeshBasicMaterial({ color: 0xff2a55 })
      );
      beam.rotation.z = Math.PI / 2;
      beam.position.y = 2.6;
      addInkOutline(beam, 0.12);
      g.add(beam);
      this.scene.add(g);

      this.traps.push({
        type: 'laser',
        t,
        pos: s.pos.clone(),
        halfWidth: s.width * 0.44,
        tangent: s.tangent.clone(),
        right: s.right.clone(),
        mesh: g,
        beam,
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
        new THREE.CylinderGeometry(2.6, 3.8, 0.7, 10),
        createToonMaterial(0x6e3b28)
      );
      addInkOutline(vent, 0.18);
      const plume = new THREE.Mesh(
        new THREE.ConeGeometry(2.2, 13, 8),
        new THREE.MeshBasicMaterial({ color: 0xff9d47, transparent: true, opacity: 0.78 })
      );
      plume.position.y = 6.5;
      g.add(vent, plume);
      this.scene.add(g);

      this.traps.push({
        type: 'geyser',
        t,
        pos,
        radius: 3.6,
        mesh: g,
        plume,
        phase: t * 30,
        erupting: false,
        cooldown: 0,
      });
    };

    // Place hazards across all 4 biomes
    addMine(0.12, -0.32);
    addMine(0.12, 0.35);
    addMine(0.29, 0.15);
    addMine(0.39, -0.25);
    addMine(0.65, 0.0);
    addMine(0.84, -0.28);
    addMine(0.90, 0.28);

    addOilSlick(0.19, 0.25, 4.6);
    addOilSlick(0.55, -0.35, 5.4);
    addOilSlick(0.67, 0.30, 5.4);
    addOilSlick(0.79, 0.0, 5.0);
    addOilSlick(0.88, -0.22, 4.6);

    addLaserGate(0.78);
    addLaserGate(0.85);
    addLaserGate(0.92);

    addGeyser(0.27, -0.18);
    addGeyser(0.35, 0.28);
    addGeyser(0.44, -0.1);
  }

  /**
   * Allows players to dynamically drop an oil slick or shock mine behind them!
   */
  spawnDynamicTrap(type, pos, t) {
    const g = new THREE.Group();
    g.position.copy(pos);
    let mesh;
    if (type === 'mine') {
      mesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.5, 0),
        createToonMaterial(0xd946ef, { emissive: 0xd946ef, emissiveIntensity: 0.5 })
      );
      addInkOutline(mesh, 0.14);
      g.position.y += 1.4;
    } else {
      mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(4.2, 4.5, 0.2, 10),
        createToonMaterial(0x1f1926, { emissive: 0x6b21a8, emissiveIntensity: 0.3 })
      );
      addInkOutline(mesh, 0.12);
      g.position.y += 0.15;
    }
    g.add(mesh);
    this.scene.add(g);

    const trap = {
      type,
      t,
      pos: g.position.clone(),
      radius: type === 'mine' ? 3.2 : 4.4,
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
        p.mesh.rotation.y += dt * 2.1;
        p.mesh.position.y = p.baseY + Math.sin(elapsed * 3.2 + p.t * 40) * 0.45;
      }
    }

    // Animate boost rings
    for (const g of this.boostGates) {
      g.mesh.rotation.z += dt * 1.8;
    }

    // Animate props
    for (const ap of this.animatedProps) {
      if (ap.type === 'spinZ') ap.mesh.rotation.z += dt * ap.speed;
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
        const cycle = Math.sin(elapsed * 2.1 + tr.phase);
        tr.active = cycle > -0.15;
        tr.beam.visible = tr.active;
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
