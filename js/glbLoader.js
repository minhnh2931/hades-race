import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { addInkOutline, getToonGradientMap } from './toon.js';

const loader = new GLTFLoader();
const modelCache = new Map();

/**
 * Attempts to load an optional custom .glb model from ./assets/models/<filename>.
 * Automatically converts materials to stylized cel-shaded MeshToonMaterial + ink outlines!
 * Returns null gracefully if the file doesn't exist so procedural models work out of the box.
 */
export async function tryLoadCustomGLB(filename, targetSize = 5.5) {
  if (modelCache.has(filename)) {
    const cached = modelCache.get(filename);
    return cached ? cached.clone(true) : null;
  }

  const url = `./assets/models/${filename}`;
  try {
    const head = await fetch(url, { method: 'HEAD' });
    if (!head.ok) {
      modelCache.set(filename, null);
      return null;
    }

    const gltf = await loader.loadAsync(url);
    const root = gltf.scene;

    // Normalize scale & center
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const scale = targetSize / maxDim;
    root.scale.setScalar(scale);

    const center = box.getCenter(new THREE.Vector3()).multiplyScalar(scale);
    root.position.sub(center);

    // Apply cel-shading + shadows + ink outlines to imported meshes
    root.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        const oldMat = obj.material;
        obj.material = new THREE.MeshToonMaterial({
          color: oldMat?.color || 0xffffff,
          map: oldMat?.map || null,
          gradientMap: getToonGradientMap(),
        });
        addInkOutline(obj, 0.045);
      }
    });

    const wrapper = new THREE.Group();
    wrapper.add(root);
    modelCache.set(filename, wrapper);
    return wrapper.clone(true);
  } catch (_) {
    modelCache.set(filename, null);
    return null;
  }
}
