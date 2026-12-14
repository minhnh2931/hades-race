import * as THREE from 'three';

let _gradientMap = null;
const _outlineGeomCache = new WeakMap();
const _outlineMatCache = new Map();

export const INK_COLOR = 0x1e1614;

/**
 * 3-step crisp cel-shading gradient map (shadow / mid / bright).
 */
export function getToonGradientMap() {
  if (_gradientMap) return _gradientMap;
  // 4-tone stylized comic palette
  const data = new Uint8Array([
    105, 105, 105, 255,
    175, 175, 175, 255,
    225, 225, 225, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  _gradientMap = tex;
  return tex;
}

export function createToonMaterial(color, opts = {}) {
  return new THREE.MeshToonMaterial({
    color,
    map: opts.map ?? null,
    gradientMap: getToonGradientMap(),
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
    vertexColors: opts.vertexColors ?? false,
  });
}

function getSmoothedGeometry(geom) {
  if (_outlineGeomCache.has(geom)) return _outlineGeomCache.get(geom);

  const clone = geom.clone();
  const pos = clone.attributes.position;
  const norm = clone.attributes.normal;
  if (!pos || !norm) {
    _outlineGeomCache.set(geom, clone);
    return clone;
  }

  // Average normals for vertices sharing identical coordinates so sharp-edged boxes have seamless outlines
  const accum = new Map();
  const keyFor = (i) =>
    `${Math.round(pos.getX(i) * 1000)}_${Math.round(pos.getY(i) * 1000)}_${Math.round(pos.getZ(i) * 1000)}`;

  for (let i = 0; i < pos.count; i++) {
    const k = keyFor(i);
    let entry = accum.get(k);
    if (!entry) {
      entry = [0, 0, 0];
      accum.set(k, entry);
    }
    entry[0] += norm.getX(i);
    entry[1] += norm.getY(i);
    entry[2] += norm.getZ(i);
  }

  const smoothArr = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const entry = accum.get(keyFor(i));
    const len = Math.hypot(entry[0], entry[1], entry[2]) || 1;
    smoothArr[i * 3] = entry[0] / len;
    smoothArr[i * 3 + 1] = entry[1] / len;
    smoothArr[i * 3 + 2] = entry[2] / len;
  }

  clone.setAttribute('smoothNormal', new THREE.BufferAttribute(smoothArr, 3));
  _outlineGeomCache.set(geom, clone);
  return clone;
}

function getOutlineMaterial(thickness = 0.055, colorHex = INK_COLOR) {
  const key = `${thickness.toFixed(4)}_${colorHex}`;
  if (_outlineMatCache.has(key)) return _outlineMatCache.get(key);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uThickness: { value: thickness },
    },
    vertexShader: `
      attribute vec3 smoothNormal;
      uniform float uThickness;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        float distScale = clamp(length(mvPos.xyz) * 0.014, 0.75, 2.4);
        vec3 extruded = position + smoothNormal * (uThickness * distScale);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(extruded, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: true,
  });
  _outlineMatCache.set(key, mat);
  return mat;
}

/**
 * Adds a crisp Red-Scarf style ink outline child mesh using smoothed normals.
 */
export function addInkOutline(mesh, thickness = 0.05, colorHex = INK_COLOR) {
  if (!mesh || !mesh.geometry) return null;
  const smoothGeom = getSmoothedGeometry(mesh.geometry);
  const outlineMat = getOutlineMaterial(thickness, colorHex);
  const outlineMesh = new THREE.Mesh(smoothGeom, outlineMat);
  outlineMesh.renderOrder = -1;
  outlineMesh.raycast = () => {};
  mesh.add(outlineMesh);
  return outlineMesh;
}

/**
 * Recursively adds ink outlines to all meshes inside a Group.
 */
export function outlineGroup(group, thickness = 0.045) {
  group.traverse((obj) => {
    if (obj.isMesh && !obj.userData.noOutline && obj.material?.side !== THREE.BackSide) {
      addInkOutline(obj, obj.userData.outlineWidth ?? thickness);
    }
  });
  return group;
}

/**
 * Creates a dynamic cel-shaded desert sky dome + comic clouds + distant Sky Halo!
 */
export function createSkyEnvironment(scene) {
  const skyUniforms = {
    uTopColor: { value: new THREE.Color(0x3eb8c8) },
    uHorizonColor: { value: new THREE.Color(0xf7d7a3) },
    uSunDir: { value: new THREE.Vector3(0.45, 0.55, -0.7).normalize() },
  };

  const skyGeo = new THREE.SphereGeometry(4200, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      varying vec3 vWorldDir;
      void main() {
        float h = clamp(vWorldDir.y, 0.0, 1.0);
        // Stepped comic gradient + smooth blend
        float band = mix(pow(h, 0.58), floor(pow(h, 0.6) * 6.0) / 6.0, 0.25);
        vec3 col = mix(uHorizonColor, uTopColor, band);

        // Crisp stylized primary sun disc with halo
        float sunDot = dot(normalize(vWorldDir), normalize(uSunDir));
        if (sunDot > 0.9945) {
          col = vec3(1.0, 0.97, 0.85);
        } else if (sunDot > 0.985) {
          col = mix(col, vec3(1.0, 0.86, 0.55), 0.55);
        } else if (sunDot > 0.96) {
          col = mix(col, vec3(1.0, 0.82, 0.55), 0.18);
        }
        // Smaller warm secondary sun (Tatooine twin suns!)
        vec3 sun2Dir = normalize(vec3(0.72, 0.42, -0.62));
        float sun2Dot = dot(normalize(vWorldDir), sun2Dir);
        if (sun2Dot > 0.9975) {
          col = vec3(1.0, 0.78, 0.55);
        } else if (sun2Dot > 0.992) {
          col = mix(col, vec3(1.0, 0.6, 0.4), 0.5);
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyMesh);

  // Distant colossal floating Sky Halo (homage to Red Scarf!)
  const haloGroup = new THREE.Group();
  haloGroup.position.set(0, 520, -2100);
  const ringMat = createToonMaterial(0xd7a882);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(420, 26, 8, 28), ringMat);
  ring.rotation.x = Math.PI * 0.44;
  addInkOutline(ring, 3.2);
  haloGroup.add(ring);

  // Towers on the halo
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const h = i % 4 === 0 ? 110 : 60;
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(8, 16, h, 6), ringMat);
    spire.position.set(Math.cos(a) * 420, h * 0.35 + Math.sin(a) * 64, Math.sin(a) * 390);
    addInkOutline(spire, 2.2);
    haloGroup.add(spire);
  }
  scene.add(haloGroup);

  // Comic flat cloud ribbons
  const cloudGroup = new THREE.Group();
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xfbf4e9 });
  for (let i = 0; i < 28; i++) {
    const cluster = new THREE.Group();
    const angle = (i / 28) * Math.PI * 2;
    const radius = 1800 + (i % 3) * 300;
    cluster.position.set(Math.cos(angle) * radius, 170 + (i % 4) * 45, Math.sin(angle) * radius);
    cluster.lookAt(0, cluster.position.y, 0);

    const puffs = 3 + (i % 3);
    for (let p = 0; p < puffs; p++) {
      const w = 45 + ((i * 17 + p * 23) % 40);
      const h = 14 + ((i + p) % 3) * 5;
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, 14), cloudMat);
      box.position.set((p - 1) * 32, (p % 2) * 8, 0);
      addInkOutline(box, 1.2);
      cluster.add(box);
    }
    cloudGroup.add(cluster);
  }
  scene.add(cloudGroup);

  // Bright warm comic desert lighting so shadowed canyon walls stay colorful, never pitch black
  const ambient = new THREE.AmbientLight(0xffeedb, 0.38);
  scene.add(ambient);

  const hemi = new THREE.HemisphereLight(0xfff5e4, 0xd6895e, 1.38);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff6e0, 1.35);
  sun.position.set(85, 135, -95);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 2048;
  sun.shadow.mapSize.height = 2048;
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 360;
  const d = 105;
  sun.shadow.camera.left = -d;
  sun.shadow.camera.right = d;
  sun.shadow.camera.top = d;
  sun.shadow.camera.bottom = -d;
  sun.shadow.bias = -0.0008;
  scene.add(sun);
  scene.add(sun.target);

  const rim = new THREE.DirectionalLight(0x7be0ff, 0.36);
  rim.position.set(-140, 80, 160);
  scene.add(rim);

  return {
    skyMesh,
    skyUniforms,
    haloGroup,
    cloudGroup,
    sun,
    hemi,
    updateSkyForBiome(biome, dt, playerPos) {
      skyMesh.position.copy(playerPos);
      // Follow player with directional shadow frustum so shadows stay crisp everywhere on track!
      sun.target.position.copy(playerPos);
      sun.position.set(playerPos.x + 75, playerPos.y + 125, playerPos.z - 85);
      skyUniforms.uTopColor.value.lerp(new THREE.Color(biome.skyTop), dt * 1.4);
      skyUniforms.uHorizonColor.value.lerp(new THREE.Color(biome.skyHorizon), dt * 1.4);
      if (scene.fog) {
        scene.fog.color.lerp(new THREE.Color(biome.skyHorizon), dt * 1.4);
      }
      haloGroup.rotation.y += dt * 0.015;
    },
  };
}
