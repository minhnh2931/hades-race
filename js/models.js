import * as THREE from 'three';
import { addInkOutline, createToonMaterial } from './toon.js';
import { getArmorPanelTexture, getHazardStripeTexture, getSmokeWispTexture } from './textures.js';
import { tryLoadCustomGLB } from './glbLoader.js';

function enableShadow(mesh, cast = true, receive = true) {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

/**
 * Builds a high-detail stylized cel-shaded Star Wars Podracer with realistic
 * bolted-on Armor, Weapon, and Thruster attachments + optional .glb hull override!
 * Local forward direction is -Z.
 */
export function createPodracerMesh(hullConfig, primaryColorHex, loadout = {}, accentColorHex = null) {
  const root = new THREE.Group();
  const panelTex = getArmorPanelTexture();
  const hazardTex = getHazardStripeTexture();

  const mainMat = createToonMaterial(primaryColorHex, { map: panelTex });
  const accentMat = createToonMaterial(accentColorHex ?? hullConfig.accent ?? 0xf6c945, { map: panelTex });
  const hazardMat = createToonMaterial(0xffffff, { map: hazardTex });
  const metalMat = createToonMaterial(0x88909c, { map: panelTex });
  const darkMetalMat = createToonMaterial(0x36343c);
  const brassMat = createToonMaterial(0xd9a13b);
  const leatherMat = createToonMaterial(0x6e4736);
  const scarfMat = createToonMaterial(0xe63946);
  const glassMat = createToonMaterial(0x284b63, { emissive: 0x16324f, emissiveIntensity: 0.35 });
  const energyHex = loadout.energyColor ?? 0x3ef0ff;
  const cyanGlowMat = new THREE.MeshBasicMaterial({ color: energyHex });
  const orangeGlowMat = new THREE.MeshBasicMaterial({ color: 0xff6b2b });
  const magGlowMat = new THREE.MeshBasicMaterial({ color: 0xb565ff });

  const isSplitX = hullConfig.id === 'splitx';
  const isDart = hullConfig.id === 'turbodart';
  const isWarden = hullConfig.id === 'dunewarden';
  const isViper = hullConfig.id === 'twinviper';

  const engSpread = isSplitX ? 2.08 : isDart ? 1.52 : isViper ? 1.65 : isWarden ? 1.88 : 1.76;
  const engLen = isSplitX ? 3.55 : isDart ? 4.15 : isViper ? 4.45 : 3.35;
  const engRad = isSplitX ? 0.64 : isDart ? 0.44 : isViper ? 0.48 : 0.54;

  const hullGroup = new THREE.Group();
  root.add(hullGroup);

  const turbines = [];
  const flames = [];
  const innerFlames = [];
  const rotorRings = [];
  const gyroRings = [];
  const sawBlades = [];
  const steeringFlaps = [];
  const plasmaArcs = [];

  // --- TWIN FRONT TURBINE ENGINES ---
  for (const side of [-1, 1]) {
    const turb = new THREE.Group();
    turb.position.set(side * engSpread, 0.32, -2.05);

    // Main cylindrical turbine housing with riveted panel texture
    const body = enableShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(engRad * 0.86, engRad * 1.02, engLen, 10), mainMat)
    );
    body.rotation.x = Math.PI / 2;
    addInkOutline(body, 0.06);
    turb.add(body);

    // Tapered rear engine cowling
    const rearCowl = enableShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(engRad * 1.02, engRad * 0.72, 0.9, 10), darkMetalMat)
    );
    rearCowl.rotation.x = Math.PI / 2;
    rearCowl.position.z = engLen * 0.5 + 0.35;
    addInkOutline(rearCowl, 0.055);
    turb.add(rearCowl);

    // Sculpted Anakin-style front intake ring + 3 radial intake air-scoops!
    const intake = enableShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(engRad * 1.02, engRad * 0.88, 0.62, 10), accentMat)
    );
    intake.rotation.x = Math.PI / 2;
    intake.position.z = -engLen * 0.5 - 0.18;
    addInkOutline(intake, 0.058);
    turb.add(intake);

    // Spinning turbine fan blades inside front intake
    const fanGroup = new THREE.Group();
    fanGroup.position.z = -engLen * 0.5 - 0.36;
    const fanHub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.16, 8), cyanGlowMat);
    fanHub.rotation.x = Math.PI / 2;
    fanGroup.add(fanHub);
    for (let b = 0; b < 6; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(engRad * 1.55, 0.1, 0.05), darkMetalMat);
      blade.rotation.z = (b / 6) * Math.PI;
      fanGroup.add(blade);
    }
    turb.add(fanGroup);
    rotorRings.push(fanGroup);

    // Glowing intake ring
    const intakeGlow = new THREE.Mesh(new THREE.TorusGeometry(engRad * 0.76, 0.055, 6, 16), cyanGlowMat);
    intakeGlow.position.z = -engLen * 0.5 - 0.48;
    turb.add(intakeGlow);

    // 3 heavy radiator / intake scoops around turbine body
    for (let f = 0; f < 3; f++) {
      const ang = (f / 3) * Math.PI * 2 + (side < 0 ? 0.35 : -0.35);
      const scoop = enableShadow(new THREE.Mesh(new THREE.BoxGeometry(0.18, engRad * 1.25, 1.35), accentMat));
      scoop.position.set(Math.cos(ang) * engRad * 0.92, Math.sin(ang) * engRad * 0.92, -0.35);
      scoop.rotation.z = ang;
      addInkOutline(scoop, 0.04);
      turb.add(scoop);

      // Vent stripe on scoop
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.7), darkMetalMat);
      vent.position.set(Math.cos(ang) * engRad * 1.05, Math.sin(ang) * engRad * 1.05, -0.35);
      vent.rotation.z = ang;
      turb.add(vent);
    }

    // Dual-layer animated exhaust flame cones
    const flameOuter = new THREE.Mesh(
      new THREE.ConeGeometry(engRad * 0.56, 2.35, 8),
      new THREE.MeshBasicMaterial({ color: 0xff8a2b, transparent: true, opacity: 0.88 })
    );
    flameOuter.rotation.x = -Math.PI / 2;
    flameOuter.position.z = engLen * 0.5 + 1.65;
    turb.add(flameOuter);
    flames.push(flameOuter);

    const flameInner = new THREE.Mesh(
      new THREE.ConeGeometry(engRad * 0.3, 1.45, 7),
      new THREE.MeshBasicMaterial({ color: 0xfff3b0 })
    );
    flameInner.rotation.x = -Math.PI / 2;
    flameInner.position.z = engLen * 0.5 + 1.3;
    turb.add(flameInner);
    innerFlames.push(flameInner);

    // =========================================================
    // BOLTED-ON EQUIPMENT ATTACHMENTS (LOOK MECHANICALLY REAL!)
    // =========================================================

    // --- 1. ARMOR ATTACHMENTS ---
    if (loadout.armor === 'ram') {
      // Heavy welded ram plate with hazard stripes + serrated double spikes!
      const mountBracket = enableShadow(new THREE.Mesh(new THREE.BoxGeometry(engRad * 1.6, 0.32, 0.75), darkMetalMat));
      mountBracket.position.set(0, -0.1, -engLen * 0.5 - 0.55);
      addInkOutline(mountBracket, 0.045);
      turb.add(mountBracket);

      const ramBumper = enableShadow(new THREE.Mesh(new THREE.BoxGeometry(engRad * 1.85, 0.45, 0.35), hazardMat));
      ramBumper.position.set(0, -0.05, -engLen * 0.5 - 0.85);
      addInkOutline(ramBumper, 0.05);
      turb.add(ramBumper);

      for (const sx of [-0.35, 0.35]) {
        const spike = enableShadow(new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.35, 5), metalMat));
        spike.rotation.x = -Math.PI / 2;
        spike.position.set(sx, -0.05, -engLen * 0.5 - 1.55);
        addInkOutline(spike, 0.055);
        turb.add(spike);
      }
    } else if (loadout.armor === 'repulsor') {
      // Bolted hexagonal repulsor emitter pods on outer & inner flanks
      const emitterMount = enableShadow(new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.48, 0.9), darkMetalMat));
      emitterMount.position.set(side * (engRad + 0.14), 0.05, -0.4);
      addInkOutline(emitterMount, 0.04);
      turb.add(emitterMount);

      const emitterHex = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 6), metalMat));
      emitterHex.rotation.z = Math.PI / 2;
      emitterHex.position.set(side * (engRad + 0.34), 0.05, -0.4);
      addInkOutline(emitterHex, 0.04);
      turb.add(emitterHex);

      const emitterCore = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.26, 6), cyanGlowMat);
      emitterCore.rotation.z = Math.PI / 2;
      emitterCore.position.set(side * (engRad + 0.36), 0.05, -0.4);
      turb.add(emitterCore);
    } else if (loadout.armor === 'feather') {
      // Swept aerodynamic carbon winglet canards + sleek needle nosecone
      const canard = enableShadow(new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.09, 0.72), accentMat));
      canard.position.set(side * (engRad + 0.48), 0.15, -0.75);
      canard.rotation.y = -side * 0.42;
      canard.rotation.z = side * 0.18;
      addInkOutline(canard, 0.04);
      turb.add(canard);

      const needle = enableShadow(new THREE.Mesh(new THREE.ConeGeometry(engRad * 0.38, 1.15, 6), accentMat));
      needle.rotation.x = -Math.PI / 2;
      needle.position.z = -engLen * 0.5 - 0.85;
      addInkOutline(needle, 0.045);
      turb.add(needle);
    } else if (loadout.armor === 'heavycage') {
      // Heavy Mad-Max style steel roll-cage armor bars around turbines
      for (const zOff of [-1.0, 0.0, 1.0]) {
        const cageRing = enableShadow(new THREE.Mesh(new THREE.TorusGeometry(engRad + 0.16, 0.08, 6, 10), metalMat));
        cageRing.position.z = zOff;
        addInkOutline(cageRing, 0.04);
        turb.add(cageRing);
      }
      const sidePlate = enableShadow(new THREE.Mesh(new THREE.BoxGeometry(0.18, engRad * 1.15, engLen * 0.85), hazardMat));
      sidePlate.position.set(side * (engRad + 0.2), 0, 0);
      addInkOutline(sidePlate, 0.045);
      turb.add(sidePlate);
    }

    // --- 2. WEAPON ATTACHMENTS (ON TURBINES) ---
    if (loadout.weapon === 'ion') {
      // Heavy underslung rotary Ion Cannon mounted on gimbal bracket beneath each turbine!
      const pylon = enableShadow(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.45, 0.75), darkMetalMat));
      pylon.position.set(-side * 0.18, -engRad - 0.16, -0.7);
      addInkOutline(pylon, 0.04);
      turb.add(pylon);

      const gunBody = enableShadow(new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 1.25), metalMat));
      gunBody.position.set(-side * 0.18, -engRad - 0.42, -0.95);
      addInkOutline(gunBody, 0.045);
      turb.add(gunBody);

      const barrel = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.6, 8), darkMetalMat));
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(-side * 0.18, -engRad - 0.42, -2.15);
      addInkOutline(barrel, 0.04);
      turb.add(barrel);

      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.045, 6, 10), cyanGlowMat);
      coil.position.set(-side * 0.18, -engRad - 0.42, -2.45);
      turb.add(coil);
    } else if (loadout.weapon === 'sidesaw') {
      // Articulated hydraulic arm bolted to outer flank holding a toothed glowing buzzsaw!
      const armBase = enableShadow(new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.3, 0.55), hazardMat));
      armBase.position.set(side * (engRad + 0.2), -0.08, -0.2);
      addInkOutline(armBase, 0.04);
      turb.add(armBase);

      const piston = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.65, 6), metalMat));
      piston.rotation.z = Math.PI / 2;
      piston.position.set(side * (engRad + 0.6), -0.08, -0.2);
      addInkOutline(piston, 0.035);
      turb.add(piston);

      const sawGroup = new THREE.Group();
      sawGroup.position.set(side * (engRad + 0.92), -0.08, -0.2);
      const disc = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.1, 12), darkMetalMat));
      addInkOutline(disc, 0.04);
      sawGroup.add(disc);

      const rimGlow = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.075, 6, 16), orangeGlowMat);
      rimGlow.rotation.x = Math.PI / 2;
      sawGroup.add(rimGlow);

      // 8 saw teeth around perimeter
      for (let t = 0; t < 8; t++) {
        const a = (t / 8) * Math.PI * 2;
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 4), orangeGlowMat);
        tooth.position.set(Math.cos(a) * 0.82, 0, Math.sin(a) * 0.82);
        tooth.rotation.z = -Math.PI / 2;
        tooth.rotation.y = -a;
        sawGroup.add(tooth);
      }
      turb.add(sawGroup);
      sawBlades.push(sawGroup);
    } else if (loadout.weapon === 'mortar') {
      // Heavy top-mounted twin Plasma Mortar launch tubes on each turbine
      const mount = enableShadow(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.8), darkMetalMat));
      mount.position.set(0, engRad + 0.14, -0.2);
      addInkOutline(mount, 0.04);
      turb.add(mount);

      const tube = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 1.55, 8), metalMat));
      tube.rotation.x = Math.PI / 2 - 0.18;
      tube.position.set(0, engRad + 0.42, -0.35);
      addInkOutline(tube, 0.045);
      turb.add(tube);

      const muzzle = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 6, 12), orangeGlowMat);
      muzzle.position.set(0, engRad + 0.56, -1.1);
      turb.add(muzzle);
    }

    // --- 3. THRUSTER ATTACHMENTS (ON TURBINES) ---
    if (loadout.thruster === 'overdrive') {
      // Exposed glowing red-hot turbo manifold pipes + extended afterburner petals!
      for (const py of [0.32, -0.32]) {
        const pipe = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.2, 6), orangeGlowMat));
        pipe.rotation.x = Math.PI / 2;
        pipe.position.set(side * (engRad * 0.9), py, 0.35);
        addInkOutline(pipe, 0.035);
        turb.add(pipe);
      }
      for (let p = 0; p < 6; p++) {
        const a = (p / 6) * Math.PI * 2;
        const petal = enableShadow(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.72), darkMetalMat));
        petal.position.set(Math.cos(a) * engRad * 0.62, Math.sin(a) * engRad * 0.62, engLen * 0.5 + 0.85);
        petal.rotation.z = a;
        addInkOutline(petal, 0.035);
        turb.add(petal);
      }
    } else if (loadout.thruster === 'gyro') {
      // Spinning brass gimbaled gyroscope stabilizer beneath each turbine!
      const gyroRing = enableShadow(new THREE.Mesh(new THREE.TorusGeometry(engRad * 0.78, 0.085, 6, 16), brassMat));
      gyroRing.rotation.x = Math.PI / 2;
      gyroRing.position.set(0, -engRad - 0.18, 0.25);
      addInkOutline(gyroRing, 0.04);
      turb.add(gyroRing);
      gyroRings.push(gyroRing);
    } else if (loadout.thruster === 'magdrift') {
      // Angled magnetic drift-fins + purple/cyan glowing coils along rear housing
      const magFin = enableShadow(new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 1.2), darkMetalMat));
      magFin.position.set(side * (engRad + 0.42), -0.05, 0.9);
      magFin.rotation.z = -side * 0.35;
      addInkOutline(magFin, 0.04);
      turb.add(magFin);

      const magStrip = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.08, 0.32), magGlowMat);
      magStrip.position.set(side * (engRad + 0.45), 0.03, 0.9);
      magStrip.rotation.z = -side * 0.35;
      turb.add(magStrip);
    } else if (loadout.thruster === 'aerohop') {
      // Downward-angled hover-lift vectored jet pods beneath each turbine
      for (const zOff of [-0.65, 0.65]) {
        const pod = enableShadow(new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.65, 7), darkMetalMat));
        pod.position.set(0, -engRad - 0.22, zOff);
        addInkOutline(pod, 0.038);
        turb.add(pod);
        const jet = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.55, 6), cyanGlowMat);
        jet.rotation.x = Math.PI;
        jet.position.set(0, -engRad - 0.68, zOff);
        turb.add(jet);
      }
    }

    // --- DUAL STEEL TETHER CABLES + SHACKLES BACK TO COCKPIT ---
    for (const cy of [-0.12, 0.12]) {
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.85, 5), metalMat);
      cable.rotation.x = Math.PI / 2;
      cable.rotation.z = side * 0.36;
      cable.position.set(-side * engSpread * 0.46, cy - 0.05, 2.55);
      addInkOutline(cable, 0.025);
      turb.add(cable);
    }

    hullGroup.add(turb);
    turbines.push(turb);
  }

  // --- HEAVY FRONT BULL-BAR BRIDGE & DUAL PLASMA ENERGY BINDER GROUP ---
  const binderGroup = new THREE.Group();
  if (loadout.armor === 'ram') {
    const bullBar = enableShadow(new THREE.Mesh(new THREE.BoxGeometry(engSpread * 2 - 0.3, 0.26, 0.28), hazardMat));
    bullBar.position.set(0, 0.25, -engLen * 0.5 - 2.9);
    addInkOutline(bullBar, 0.055);
    binderGroup.add(bullBar);
  }

  for (let a = 0; a < 2; a++) {
    const arc = new THREE.Mesh(
      new THREE.CylinderGeometry(a === 0 ? 0.12 : 0.06, a === 0 ? 0.12 : 0.06, engSpread * 2 - 0.65, 6),
      a === 0 ? cyanGlowMat : new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    arc.rotation.z = Math.PI / 2;
    arc.position.set(0, 0.32 + (a === 0 ? 0 : 0.06), -2.65);
    binderGroup.add(arc);
    plasmaArcs.push(arc);
  }
  hullGroup.add(binderGroup);

  // --- SCULPTED REAR COCKPIT POD ---
  const cockpit = new THREE.Group();
  cockpit.position.set(0, 0.18, 1.72);

  // Main armored chassis tub (always stays so pod remains visible)
  const hull = enableShadow(new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.88, 2.55), mainMat));
  addInkOutline(hull, 0.065);
  cockpit.add(hull);

  // Removable cockpit shell/canopy group (falls off if cockpit reaches 0%!)
  const cockpitArmorGroup = new THREE.Group();
  const nose = enableShadow(new THREE.Mesh(new THREE.ConeGeometry(0.78, 1.45, 6), accentMat));
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -1.95;
  addInkOutline(nose, 0.06);
  cockpitArmorGroup.add(nose);

  const windshield = enableShadow(new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 0.62), glassMat));
  windshield.position.set(0, 0.56, -0.58);
  windshield.rotation.x = 0.48;
  addInkOutline(windshield, 0.04);
  cockpitArmorGroup.add(windshield);

  const rollBar = enableShadow(new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.075, 6, 12, Math.PI), darkMetalMat));
  rollBar.position.set(0, 0.52, 0.58);
  addInkOutline(rollBar, 0.038);
  cockpitArmorGroup.add(rollBar);
  cockpit.add(cockpitArmorGroup);

  // Articulated rear stabilizer wings group (falls off if stabilizer reaches 0%!)
  const stabilizerGroup = new THREE.Group();
  for (const side of [-1, 1]) {
    const flap = enableShadow(new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.12, 1.25), accentMat));
    flap.position.set(side * 1.02, 0.14, 0.48);
    flap.rotation.z = side * 0.22;
    addInkOutline(flap, 0.05);
    stabilizerGroup.add(flap);
    steeringFlaps.push({ mesh: flap, side });
  }
  cockpit.add(stabilizerGroup);

  // Pilot + Helmet + Glowing Aviator Goggles + 4-Segment Flowing Red Scarf!
  const torso = enableShadow(new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.62, 0.56), leatherMat));
  torso.position.set(0, 0.58, 0.12);
  addInkOutline(torso, 0.05);
  cockpit.add(torso);

  const helmet = enableShadow(new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), leatherMat));
  helmet.position.set(0, 1.08, 0.1);
  addInkOutline(helmet, 0.05);
  cockpit.add(helmet);

  const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.17, 0.24), cyanGlowMat);
  goggles.position.set(0, 1.1, -0.18);
  addInkOutline(goggles, 0.035);
  cockpit.add(goggles);

  const scarfSegments = [];
  const cockpitMod = loadout.cockpit || 'scarf';
  if (cockpitMod === 'scarf') {
    for (let s = 0; s < 4; s++) {
      const seg = enableShadow(
        new THREE.Mesh(new THREE.BoxGeometry(0.30 - s * 0.04, 0.09, 0.58), scarfMat)
      );
      seg.position.set(0, 0.98 - s * 0.03, 0.62 + s * 0.52);
      addInkOutline(seg, 0.04);
      cockpit.add(seg);
      scarfSegments.push(seg);
    }
  } else if (cockpitMod === 'spoiler') {
    // Double-deck rear racing wing spoiler!
    for (const side of [-0.62, 0.62]) {
      const strut = enableShadow(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.95, 0.42), darkMetalMat));
      strut.position.set(side, 0.72, 1.02);
      strut.rotation.x = -0.22;
      addInkOutline(strut, 0.04);
      cockpit.add(strut);
    }
    const wingTop = enableShadow(new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.12, 0.62), accentMat));
    wingTop.position.set(0, 1.24, 1.15);
    wingTop.rotation.x = 0.14;
    addInkOutline(wingTop, 0.05);
    cockpit.add(wingTop);

    const wingLow = enableShadow(new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.1, 0.42), mainMat));
    wingLow.position.set(0, 0.88, 1.05);
    addInkOutline(wingLow, 0.045);
    cockpit.add(wingLow);
  } else if (cockpitMod === 'pennants') {
    // Twin tall desert racing flags fluttering behind cockpit
    for (const side of [-0.62, 0.62]) {
      const pole = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.85, 6), metalMat));
      pole.position.set(side, 1.12, 1.05);
      pole.rotation.x = -0.2;
      addInkOutline(pole, 0.03);
      cockpit.add(pole);

      const flag = enableShadow(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.95), scarfMat));
      flag.position.set(side, 1.72, 1.52);
      addInkOutline(flag, 0.035);
      cockpit.add(flag);
      scarfSegments.push(flag);
    }
  } else if (cockpitMod === 'spotlights') {
    // Rugged desert cage + twin glowing floodlights
    const topBar = enableShadow(new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.12, 0.12), darkMetalMat));
    topBar.position.set(0, 1.26, 0.56);
    addInkOutline(topBar, 0.035);
    cockpit.add(topBar);
    for (const side of [-0.42, 0.42]) {
      const lampBody = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.28, 8), darkMetalMat));
      lampBody.rotation.x = Math.PI / 2;
      lampBody.position.set(side, 1.44, 0.52);
      addInkOutline(lampBody, 0.035);
      cockpit.add(lampBody);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.15, 8), new THREE.MeshBasicMaterial({ color: 0xfff3a8 }));
      lens.rotation.y = Math.PI;
      lens.position.set(side, 1.44, 0.37);
      cockpit.add(lens);
    }
  }

  // --- COCKPIT-MOUNTED EQUIPMENT ---
  if (loadout.weapon === 'emp') {
    // Twin rear-mounted copper Tesla Arc Pylons with orbiting cyan rings!
    for (const side of [-1, 1]) {
      const pylon = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.05, 8), brassMat));
      pylon.position.set(side * 0.45, 0.78, 1.08);
      pylon.rotation.z = -side * 0.18;
      addInkOutline(pylon, 0.045);
      cockpit.add(pylon);

      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), cyanGlowMat);
      orb.position.set(side * 0.55, 1.32, 1.08);
      cockpit.add(orb);
    }
    const empRing = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.05, 6, 16), cyanGlowMat);
    empRing.rotation.x = Math.PI / 2;
    empRing.position.set(0, 1.25, 1.08);
    cockpit.add(empRing);
    gyroRings.push(empRing);
  }

  if (loadout.armor === 'repulsor') {
    const repRing = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.075, 6, 18), cyanGlowMat);
    repRing.rotation.x = Math.PI / 2;
    repRing.position.set(0, 0.06, 0.1);
    addInkOutline(repRing, 0.035);
    cockpit.add(repRing);
  }

  if (loadout.thruster === 'gyro') {
    const underGyro = enableShadow(new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.09, 6, 16), brassMat));
    underGyro.rotation.x = Math.PI / 2;
    underGyro.position.set(0, -0.52, 0.15);
    addInkOutline(underGyro, 0.04);
    cockpit.add(underGyro);
    gyroRings.push(underGyro);
  }

  hullGroup.add(cockpit);

  // --- ENERGY DOME SHIELD (active when Shield card is used) ---
  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(3.1, 16, 12),
    new THREE.MeshBasicMaterial({
      color: 0x3ef0ff,
      transparent: true,
      opacity: 0.26,
      wireframe: true,
    })
  );
  shieldMesh.position.set(0, 0.45, -0.3);
  shieldMesh.visible = false;
  root.add(shieldMesh);

  // Optional async .glb override if user placed custom assets/models/pod_<id>.glb
  tryLoadCustomGLB(`pod_${hullConfig.id}.glb`, 6.2).then((customModel) => {
    if (!customModel) return;
    hullGroup.visible = false;
    root.add(customModel);
  });

  const partMeshes = {
    leftEngine: turbines[0],
    rightEngine: turbines[1],
    binder: binderGroup,
    stabilizer: stabilizerGroup,
    cockpit: cockpitArmorGroup,
  };

  return {
    root,
    turbines,
    cockpit,
    flames,
    rotorRings,
    scarfSegments,
    shieldMesh,
    partMeshes,
    setPartVisible(partKey, visible) {
      if (partMeshes[partKey]) partMeshes[partKey].visible = visible;
    },
    updateVisuals(dt, elapsed, { speedRatio, boostActive, steer, shieldActive, hitFlash, roughness }) {
      // Spin front intake fans
      for (const r of rotorRings) {
        r.rotation.z += dt * (10 + speedRatio * 24);
      }
      // Spin side buzzsaws fast!
      for (const saw of sawBlades) {
        saw.rotation.y += dt * (14 + speedRatio * 18);
      }
      // Spin gyro stabilizer rings
      for (const gr of gyroRings) {
        gr.rotation.z += dt * 4.5;
        gr.rotation.x = Math.PI / 2 + Math.sin(elapsed * 3.5) * 0.22;
      }

      // Dual-layer flames scale with speed & boost
      const flameLen = boostActive ? 2.1 + Math.sin(elapsed * 44) * 0.3 : 0.45 + speedRatio * 0.95;
      const outerColor = boostActive ? energyHex : 0xff7b29;
      flames.forEach((fl, i) => {
        fl.scale.set(boostActive ? 1.4 : 0.95, flameLen, boostActive ? 1.4 : 0.95);
        fl.material.color.setHex(outerColor);
        innerFlames[i].scale.set(boostActive ? 1.25 : 0.85, flameLen * 0.72, boostActive ? 1.25 : 0.85);
      });

      // Crackling plasma energy binder arcs
      plasmaArcs.forEach((arc, idx) => {
        const pulse = 0.75 + Math.sin(elapsed * (34 + idx * 13)) * 0.4 + (boostActive ? 0.5 : 0);
        arc.scale.set(pulse, 1, pulse);
        arc.position.y = 0.32 + Math.sin(elapsed * 45 + idx * 2) * 0.08;
      });

      // Independent twin turbine shake on rough terrain!
      const vib = roughness * speedRatio * 0.2;
      turbines[0].position.y = 0.32 + Math.sin(elapsed * 36) * vib;
      turbines[1].position.y = 0.32 + Math.cos(elapsed * 39 + 1.1) * vib;
      turbines[0].rotation.z = -steer * 0.28;
      turbines[1].rotation.z = -steer * 0.28;

      // Rear stabilizer flaps respond to steering
      for (const sf of steeringFlaps) {
        sf.mesh.rotation.x = steer * sf.side * 0.32;
      }

      // Flowing Red Scarf or Pennant flags
      if (cockpitMod === 'scarf') {
        scarfSegments.forEach((seg, idx) => {
          const wave = Math.sin(elapsed * (12 + speedRatio * 15) - idx * 1.05);
          seg.position.x = wave * (0.14 + idx * 0.13) - steer * 0.2 * (idx + 1);
          seg.position.y = 0.98 + Math.cos(elapsed * 10 - idx) * 0.07;
          seg.rotation.y = wave * 0.26;
        });
      } else if (cockpitMod === 'pennants') {
        scarfSegments.forEach((flag, idx) => {
          flag.rotation.y = Math.sin(elapsed * (14 + speedRatio * 12) + idx) * 0.32 - steer * 0.25;
        });
      }

      // Shield dome
      shieldMesh.visible = !!shieldActive;
      if (shieldActive) {
        shieldMesh.rotation.y += dt * 2.4;
      }

      // Hit flash tint
      if (hitFlash > 0) {
        mainMat.emissive.setHex(0xffffff);
        mainMat.emissiveIntensity = Math.min(0.8, hitFlash * 2.2);
      } else {
        mainMat.emissiveIntensity = 0;
      }
    },
  };
}

/**
 * Tatooine Desert Pit-Bay Turntable for the interactive 3D Garage!
 */
export function createGaragePitBay() {
  const g = new THREE.Group();
  const hazardMat = createToonMaterial(0xffffff, { map: getHazardStripeTexture() });
  const metalMat = createToonMaterial(0x525866, { map: getArmorPanelTexture() });
  const sandCrateMat = createToonMaterial(0xc98a56, { map: getArmorPanelTexture() });
  const cyanMat = new THREE.MeshBasicMaterial({ color: 0x2de1fc });

  // Rotating circular platform
  const base = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.8, 0.65, 24), metalMat), false, true);
  base.position.y = 0.32;
  addInkOutline(base, 0.08);
  g.add(base);

  const rim = enableShadow(new THREE.Mesh(new THREE.TorusGeometry(5.3, 0.22, 6, 28), hazardMat), false, true);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.62;
  addInkOutline(rim, 0.05);
  g.add(rim);

  const glowRing = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.1, 6, 24), cyanMat);
  glowRing.rotation.x = Math.PI / 2;
  glowRing.position.y = 0.68;
  g.add(glowRing);

  // Side tool crates & mechanic floodlights
  for (const side of [-1, 1]) {
    const crate = enableShadow(new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 1.2), sandCrateMat));
    crate.position.set(side * 6.5, 0.55, -1.8);
    crate.rotation.y = side * 0.35;
    addInkOutline(crate, 0.06);
    g.add(crate);

    const post = enableShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 4.2, 6), metalMat));
    post.position.set(side * 6.8, 2.1, 1.6);
    addInkOutline(post, 0.05);
    g.add(post);

    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.35, 0.45), cyanMat);
    lamp.position.set(side * 6.5, 4.15, 1.6);
    addInkOutline(lamp, 0.04);
    g.add(lamp);
  }

  return g;
}

/**
 * Soft rising wispy smoke, sand dust & tumbling 3D debris system!
 * Uses translucent layered wisps (no harsh ink outlines) so smoke looks natural & never blocks driving.
 */
export class ComicDustSystem {
  constructor(scene, maxParticles = 180) {
    this.scene = scene;
    this.pool = [];
    const wispTex = getSmokeWispTexture();

    for (let i = 0; i < maxParticles; i++) {
      const mat = new THREE.SpriteMaterial({
        map: wispTex,
        color: 0xf2d1a8,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      scene.add(sprite);
      this.pool.push({
        mesh: sprite,
        mat,
        active: false,
        life: 0,
        maxLife: 0.85,
        vel: new THREE.Vector3(),
        startScale: 0.4,
        endScale: 1.8,
        startOpacity: 0.45,
        spin: 0,
      });
    }
    this.cursor = 0;

    // 3D tumbling debris pool for parts that break off at 100% damage!
    this.debrisPool = [];
    const debrisGeom = new THREE.BoxGeometry(1.1, 0.8, 1.6);
    for (let i = 0; i < 24; i++) {
      const dMat = createToonMaterial(0xe64b35);
      const dMesh = new THREE.Mesh(debrisGeom, dMat);
      addInkOutline(dMesh, 0.07);
      dMesh.visible = false;
      scene.add(dMesh);
      this.debrisPool.push({
        mesh: dMesh,
        mat: dMat,
        active: false,
        life: 0,
        maxLife: 3.4,
        floorY: 0,
        vel: new THREE.Vector3(),
        spin: new THREE.Vector3(),
      });
    }
    this.debrisCursor = 0;
  }

  spawnDebris(pos, vel, colorHex = 0xe64b35, scaleVec = [1, 1, 1], floorY = null) {
    const d = this.debrisPool[this.debrisCursor];
    this.debrisCursor = (this.debrisCursor + 1) % this.debrisPool.length;
    d.active = true;
    d.life = 0;
    d.maxLife = 3.6;
    d.floorY = floorY ?? pos.y - 2.0;
    d.vel.copy(vel);
    d.spin.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
    d.mat.color.setHex(colorHex);
    d.mesh.position.copy(pos);
    d.mesh.scale.set(scaleVec[0], scaleVec[1], scaleVec[2]);
    d.mesh.visible = true;
  }

  spawn(pos, vel, colorHex = 0xf2d1a8, startScale = 0.4, endScale = 1.6, maxLife = 0.75, startOpacity = 0.48) {
    const p = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % this.pool.length;

    p.active = true;
    p.life = 0;
    p.maxLife = maxLife;
    p.vel.copy(vel);
    p.startScale = startScale;
    p.endScale = endScale;
    p.startOpacity = startOpacity;
    p.spin = (Math.random() - 0.5) * 1.4;
    p.mat.color.setHex(colorHex);
    p.mat.opacity = startOpacity;
    p.mat.rotation = Math.random() * Math.PI * 2;
    p.mesh.position.copy(pos);
    p.mesh.scale.set(startScale, startScale, 1);
    p.mesh.visible = true;
  }

  burst(pos, count = 12, colorHex = 0xff9f43) {
    for (let i = 0; i < count; i++) {
      const v = new THREE.Vector3(
        (Math.random() - 0.5) * 18,
        3 + Math.random() * 11,
        (Math.random() - 0.5) * 18
      );
      this.spawn(pos, v, colorHex, 0.9, 3.0, 0.72, 0.68);
    }
  }

  update(dt) {
    for (const p of this.pool) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const u = p.life / p.maxLife;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.y += dt * 4.5; // smoke rises & disperses upward
      p.vel.x += (Math.random() - 0.5) * dt * 3.0;
      p.vel.z += (Math.random() - 0.5) * dt * 3.0;
      p.vel.multiplyScalar(0.95);
      p.mat.rotation += p.spin * dt;
      // Smooth ease-out expansion from small tight root to wider airy upper plume
      const ease = 1 - (1 - u) * (1 - u);
      const s = p.startScale + (p.endScale - p.startScale) * ease;
      p.mesh.scale.set(s, s * (1 + u * 0.15), 1);
      p.mat.opacity = Math.max(0, p.startOpacity * Math.pow(1 - u, 1.65));
    }

    for (const d of this.debrisPool) {
      if (!d.active) continue;
      d.life += dt;
      if (d.life >= d.maxLife) {
        d.active = false;
        d.mesh.visible = false;
        continue;
      }
      d.vel.y -= 28 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      d.mesh.rotation.x += d.spin.x * dt;
      d.mesh.rotation.y += d.spin.y * dt;
      d.mesh.rotation.z += d.spin.z * dt;
      if (d.mesh.position.y < d.floorY + 0.5) {
        d.mesh.position.y = d.floorY + 0.5;
        d.vel.y = Math.abs(d.vel.y) * 0.42;
        d.vel.x *= 0.78;
        d.vel.z *= 0.78;
        d.spin.multiplyScalar(0.75);
      }
      if (d.life > d.maxLife - 0.6) {
        const fade = (d.maxLife - d.life) / 0.6;
        d.mesh.scale.multiplyScalar(Math.max(0.05, 0.92));
      }
    }
  }
}
