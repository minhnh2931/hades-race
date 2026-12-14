import * as THREE from 'three';
import {
  CARD_KEYS,
  LOADOUT_ARMOR,
  LOADOUT_THRUSTER,
  LOADOUT_WEAPON,
  POD_HULLS,
  REWARD_CARDS,
  TRACK_CONFIG,
} from './config.js';
import { createPodracerMesh } from './models.js';
import { addInkOutline } from './toon.js';

function findById(list, id) {
  return list.find((item) => item.id === id) || list[0];
}

export class RacerEntity {
  constructor({ id, name, isPlayer, isBot, color, accentColor, hullId, loadout, track, scene }) {
    this.id = id;
    this.name = name;
    this.isPlayer = isPlayer;
    this.isBot = isBot;
    this.isRemote = !isPlayer && !isBot;
    this.color = color;
    this.accentColor = accentColor ?? null;

    this.hull = findById(POD_HULLS, hullId);
    this.loadout = {
      armor: loadout?.armor || 'ram',
      weapon: loadout?.weapon || 'ion',
      thruster: loadout?.thruster || 'overdrive',
      cockpit: loadout?.cockpit || 'scarf',
      energyColor: loadout?.energyColor ?? 0x3ef0ff,
    };
    this.armorSpec = findById(LOADOUT_ARMOR, this.loadout.armor);
    this.weaponSpec = findById(LOADOUT_WEAPON, this.loadout.weapon);
    this.thrusterSpec = findById(LOADOUT_THRUSTER, this.loadout.thruster);

    this.track = track;
    this.scene = scene;

    // 3D Model
    this.visual = createPodracerMesh(this.hull, color, this.loadout, this.accentColor);
    this.mesh = this.visual.root;
    scene.add(this.mesh);

    // Physics state
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.vy = 0;
    this.yaw = 0;
    this.angularVel = 0;
    this.roll = 0;
    this.pitch = 0;

    // Track progress
    this.trackT = 0;
    this.lastT = 0;
    this.lap = 1;
    this.totalProgress = 0; // lap - 1 + trackT
    this.finished = false;
    this.finishTime = 0;
    this.rank = 1;

    // Combat & 5 Functional Parts (0..100%)
    this.maxHp = this.hull.stats.maxHp;
    this.hp = this.maxHp;
    this.parts = {
      leftEngine: 100,
      rightEngine: 100,
      binder: 100,
      stabilizer: 100,
      cockpit: 100,
    };
    ['leftEngine', 'rightEngine', 'binder', 'stabilizer', 'cockpit'].forEach((k) => {
      this.visual.setPartVisible(k, true);
    });
    this.maxAmmo = this.weaponSpec.maxAmmo ?? 12;
    this.ammo = this.maxAmmo;
    this.boostEnergy = 70; // 0..100
    this.weaponCooldown = 0;
    this.cards = [];

    this.hyperBoostTimer = 0;
    this.shieldTimer = 0;
    this.oilTimer = 0;
    this.empTimer = 0;
    this.spinOutTimer = 0;
    this.spinOutDir = 1;
    this.draftCharge = 0;
    this.slipstreamTimer = 0;
    this.airTime = 0;
    this.respawnTimer = 0;
    this.hitFlash = 0;

    // Feel telemetry
    this.speed = 0;
    this.driftAmount = 0;
    this.roughness = 0;
    this.grip = 0.9;
    this.biomeId = 'canyon';
    this.biomeNameVi = 'Hẻm Núi Tượng Đá';
    this.shakeLevel = 0;
    this.airborne = false;

    // Remote interpolation targets
    this.netTargetPos = new THREE.Vector3();
    this.netTargetYaw = 0;
    this.netInitialized = false;

    // Latest control inputs
    this.input = { throttle: 0, steer: 0, boost: false, brake: false };
  }

  placeOnGrid(slotIndex) {
    const row = Math.floor(slotIndex / 2);
    const col = slotIndex % 2 === 0 ? -1 : 1;
    const startT = (1 - (0.004 + row * 0.0016)) % 1;
    const s = this.track.sampleAt(startT);
    const lat = col * 8.2;

    this.pos.copy(s.pos).addScaledVector(s.right, lat);
    this.pos.y += 2.1;
    this.vel.set(0, 0, 0);
    this.vy = 0;
    // Facing tangent (-Z in local space)
    this.yaw = Math.atan2(-s.tangent.x, -s.tangent.z);
    this.trackT = startT;
    this.lastT = startT;
    this.lap = 1;
    this.totalProgress = startT - 1; // slightly behind start line (< 0)
    this.finished = false;
    this.hp = this.maxHp;
    this.parts = {
      leftEngine: 100,
      rightEngine: 100,
      binder: 100,
      stabilizer: 100,
      cockpit: 100,
    };
    ['leftEngine', 'rightEngine', 'binder', 'stabilizer', 'cockpit'].forEach((k) => {
      this.visual.setPartVisible(k, true);
    });
    this.ammo = this.maxAmmo;
    this.boostEnergy = 75;
    this.cards = [];
    this.hyperBoostTimer = 0;
    this.shieldTimer = 0;
    this.oilTimer = 0;
    this.empTimer = 0;
    this.spinOutTimer = 0;
    this.respawnTimer = 0;

    this.mesh.position.copy(this.pos);
    this.mesh.rotation.set(0, this.yaw, 0);
  }

  getForwardVec(out = new THREE.Vector3()) {
    return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }

  getRightVec(out = new THREE.Vector3()) {
    return out.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
  }

  /**
   * Computes terrain-hugging aim direction (no auto-aim lock snap so dodging works!)
   * while returning any rival inside the forward reticle cone for HUD feedback.
   */
  getAimTargetAndDir(racers, maxRange = 135) {
    const fwdFlat = this.getForwardVec();
    const sHere = this.track.sampleAt(this.trackT);
    const sAhead = this.track.sampleAt((this.trackT + 0.01) % 1);
    const segDist = Math.max(8, sHere.pos.distanceTo(sAhead.pos));
    const slopeY = Math.max(-0.38, Math.min(0.38, (sAhead.pos.y - sHere.pos.y) / segDist));

    const defaultDir = new THREE.Vector3(fwdFlat.x, slopeY, fwdFlat.z).normalize();

    let bestTarget = null;
    let bestScore = -Infinity;
    const toRival = new THREE.Vector3();

    for (const r of racers) {
      if (r.id === this.id || r.respawnTimer > 0) continue;
      toRival.subVectors(r.pos, this.pos);
      const dist = toRival.length();
      if (dist < 4 || dist > maxRange) continue;

      const flatTo = new THREE.Vector3(toRival.x, 0, toRival.z).normalize();
      const align = flatTo.dot(fwdFlat);
      if (align < 0.96) continue; // ~16 deg reticle check

      const score = align * 120 - dist * 0.35;
      if (score > bestScore) {
        bestScore = score;
        bestTarget = r;
      }
    }

    return { target: bestTarget, dir: defaultDir };
  }

  getWeight() {
    return Math.max(0.65, this.hull.stats.weight + this.armorSpec.weightBonus);
  }

  /**
   * Applies damage to total HP AND to the specific Podracer part facing the impact point!
   */
  takeDamage(amount, sourceName = '', callbacks = {}, impactPoint = null, forcedPart = null) {
    if (this.respawnTimer > 0 || this.finished) return 0;
    if (this.shieldTimer > 0) return 0;

    const dmg = Math.max(0.5, amount * this.armorSpec.incomingWeaponMult);
    this.hp = Math.max(0, this.hp - dmg);
    this.hitFlash = 0.22;

    const prevParts = { ...this.parts };
    // Route part damage based on impact direction so focused hits break off a part before total wreck!
    const partScale = (dmg / Math.max(180, this.maxHp)) * 285;
    if (forcedPart && this.parts[forcedPart] !== undefined) {
      this.parts[forcedPart] = Math.max(0, this.parts[forcedPart] - partScale);
    } else if (impactPoint) {
      const fwd = this.getForwardVec();
      const right = this.getRightVec();
      const rel = new THREE.Vector3().subVectors(impactPoint, this.pos);
      const localX = rel.dot(right);
      const localZ = rel.dot(fwd);

      if (localZ > 0.35) {
        if (localX < -0.45) {
          this.parts.leftEngine = Math.max(0, this.parts.leftEngine - partScale * 0.8);
          this.parts.binder = Math.max(0, this.parts.binder - partScale * 0.35);
        } else if (localX > 0.45) {
          this.parts.rightEngine = Math.max(0, this.parts.rightEngine - partScale * 0.8);
          this.parts.binder = Math.max(0, this.parts.binder - partScale * 0.35);
        } else {
          this.parts.binder = Math.max(0, this.parts.binder - partScale * 0.75);
          this.parts.leftEngine = Math.max(0, this.parts.leftEngine - partScale * 0.25);
          this.parts.rightEngine = Math.max(0, this.parts.rightEngine - partScale * 0.25);
        }
      } else if (Math.abs(localX) > 0.5) {
        this.parts.stabilizer = Math.max(0, this.parts.stabilizer - partScale * 0.65);
        if (localX < 0) this.parts.leftEngine = Math.max(0, this.parts.leftEngine - partScale * 0.45);
        else this.parts.rightEngine = Math.max(0, this.parts.rightEngine - partScale * 0.45);
      } else {
        this.parts.cockpit = Math.max(0, this.parts.cockpit - partScale * 0.75);
        this.parts.stabilizer = Math.max(0, this.parts.stabilizer - partScale * 0.35);
      }
    } else {
      this.parts.cockpit = Math.max(0, this.parts.cockpit - partScale * 0.6);
      this.parts.stabilizer = Math.max(0, this.parts.stabilizer - partScale * 0.4);
    }

    // Check if any part just reached 0% (100% damaged) -> detach 3D part & spawn tumbling debris!
    for (const partKey of ['leftEngine', 'rightEngine', 'binder', 'stabilizer', 'cockpit']) {
      if (prevParts[partKey] > 0 && this.parts[partKey] <= 0) {
        this.visual.setPartVisible(partKey, false);
        this._spawnBrokenPartDebris(partKey, callbacks);
        if (callbacks.onPartBreak) callbacks.onPartBreak(this, partKey);
      }
    }

    if (this.isPlayer && callbacks.onShake && dmg > 6) {
      callbacks.onShake(Math.min(0.85, dmg * 0.025));
    }

    if (this.hp <= 0) {
      this.respawnTimer = 2.8;
      this.vel.multiplyScalar(0.18);
      if (callbacks.onWreck) callbacks.onWreck(this, sourceName);
    }
    return dmg;
  }

  _spawnBrokenPartDebris(partKey, callbacks) {
    if (!callbacks.dust) return;
    const fwd = this.getForwardVec();
    const right = this.getRightVec();
    const proj = this.track.project(this.pos, this.trackT);
    const floorY = proj.surfaceY;

    const specs = {
      leftEngine: { f: 2.0, r: -1.8, scale: [1.0, 1.0, 2.2], kick: -14, col: this.color },
      rightEngine: { f: 2.0, r: 1.8, scale: [1.0, 1.0, 2.2], kick: 14, col: this.color },
      binder: { f: 2.6, r: 0, scale: [2.4, 0.35, 0.45], kick: 0, col: 0xf6c945 },
      stabilizer: { f: -1.8, r: 0, scale: [1.2, 0.2, 1.1], kick: 11, col: this.hull.accent ?? 0xf6c945 },
      cockpit: { f: -1.6, r: 0, scale: [1.1, 0.65, 1.4], kick: 0, col: this.color },
    };
    const sp = specs[partKey] || specs.cockpit;
    const spawnPos = this.pos.clone().addScaledVector(fwd, sp.f).addScaledVector(right, sp.r);
    callbacks.dust.burst(spawnPos, 14, 0xff7b29);

    const debrisVel = this.vel
      .clone()
      .multiplyScalar(0.45)
      .addScaledVector(right, sp.kick || (Math.random() - 0.5) * 16)
      .add(new THREE.Vector3(0, 11 + Math.random() * 5, 0));
    callbacks.dust.spawnDebris(spawnPos, debrisVel, sp.col, sp.scale, floorY);
    if (partKey === 'stabilizer') {
      const debrisVel2 = debrisVel.clone().addScaledVector(right, -22);
      callbacks.dust.spawnDebris(spawnPos, debrisVel2, sp.col, sp.scale, floorY);
    }
  }

  addCard(cardId) {
    if (this.cards.length < 2) {
      this.cards.push(cardId);
      return true;
    }
    // Replace oldest if full
    this.cards[0] = this.cards[1];
    this.cards[1] = cardId;
    return true;
  }

  updatePhysics(dt, elapsed, raceStarted, callbacks = {}) {
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);
    if (this.weaponCooldown > 0) this.weaponCooldown = Math.max(0, this.weaponCooldown - dt);
    if (this.hyperBoostTimer > 0) this.hyperBoostTimer = Math.max(0, this.hyperBoostTimer - dt);
    if (this.shieldTimer > 0) this.shieldTimer = Math.max(0, this.shieldTimer - dt);
    if (this.oilTimer > 0) this.oilTimer = Math.max(0, this.oilTimer - dt);
    if (this.empTimer > 0) this.empTimer = Math.max(0, this.empTimer - dt);
    if (this.spinOutTimer > 0) this.spinOutTimer = Math.max(0, this.spinOutTimer - dt);
    if (this.slipstreamTimer > 0) this.slipstreamTimer = Math.max(0, this.slipstreamTimer - dt);

    // Respawn recovery
    if (this.respawnTimer > 0) {
      this.respawnTimer -= dt;
      this.mesh.visible = Math.floor(elapsed * 14) % 2 === 0;
      if (this.respawnTimer <= 0) {
        this.mesh.visible = true;
        this.hp = this.maxHp * 0.85;
        this.parts = { leftEngine: 85, rightEngine: 85, binder: 85, stabilizer: 85, cockpit: 85 };
        ['leftEngine', 'rightEngine', 'binder', 'stabilizer', 'cockpit'].forEach((k) => {
          this.visual.setPartVisible(k, true);
        });
        const s = this.track.sampleAt(this.trackT);
        this.pos.copy(s.pos);
        this.pos.y += 2.6;
        this.vel.copy(s.tangent).multiplyScalar(24);
        this.yaw = Math.atan2(-s.tangent.x, -s.tangent.z);
        this.oilTimer = 0;
        this.empTimer = 0;
        this.spinOutTimer = 0;
      }
      return;
    }
    this.mesh.visible = true;

    const proj = this.track.project(this.pos, this.trackT);
    this.roughness = proj.roughness;
    this.grip = proj.grip;
    this.biomeId = proj.biome.id;
    this.biomeNameVi = proj.biome.nameVi;

    // Update lap progress
    this._updateLapProgress(proj.t, elapsed, callbacks);

    // Before race GO, just hover idle
    if (!raceStarted) {
      const hoverTarget = proj.surfaceY + 2.0 + Math.sin(elapsed * 4 + this.yaw) * 0.14;
      this.pos.y += (hoverTarget - this.pos.y) * Math.min(1, dt * 10);
      this.mesh.position.copy(this.pos);
      this.mesh.rotation.set(0, this.yaw, 0);
      this.visual.updateVisuals(dt, elapsed, {
        speedRatio: 0.12,
        boostActive: false,
        steer: 0,
        shieldActive: false,
        hitFlash: 0,
        roughness: 0,
      });
      return;
    }

    const { throttle, steer, boost, brake } = this.input;
    const isBoosting =
      this.hyperBoostTimer > 0 || (boost && this.boostEnergy > 4 && throttle >= 0 && this.empTimer <= 0);

    const leftRatio = this.parts.leftEngine / 100;
    const rightRatio = this.parts.rightEngine / 100;
    const binderRatio = this.parts.binder / 100;
    const stabRatio = this.parts.stabilizer / 100;
    const cockpitRatio = this.parts.cockpit / 100;

    if (boost && this.hyperBoostTimer <= 0 && this.boostEnergy > 4 && this.empTimer <= 0) {
      this.boostEnergy = Math.max(0, this.boostEnergy - 24 * dt);
    } else {
      const regen = 5.0 * (0.45 + 0.55 * cockpitRatio);
      this.boostEnergy = Math.min(100, this.boostEnergy + regen * dt);
    }

    const fwd = this.getForwardVec();
    const right = this.getRightVec();

    // Slower, steady, controllable Podracer pace + Part damage speed penalty!
    const avgEngine = (leftRatio + rightRatio) * 0.5;
    const engineSpeedFactor = 0.70 + 0.30 * avgEngine;
    const baseTopSpeed = 66 * this.hull.stats.topSpeed * this.thrusterSpec.topSpeedMult * engineSpeedFactor;
    const slipMult = this.slipstreamTimer > 0 ? 1.14 : 1.0;
    const topSpeed =
      (this.hyperBoostTimer > 0
        ? baseTopSpeed * 1.24
        : isBoosting
          ? baseTopSpeed * (1.16 * this.thrusterSpec.boostMult)
          : this.empTimer > 0
            ? baseTopSpeed * 0.58
            : baseTopSpeed) * slipMult;

    const baseAccel = 48 * this.hull.stats.accel * this.armorSpec.accelMult * (0.65 + 0.35 * avgEngine);
    const accelForce =
      this.hyperBoostTimer > 0
        ? baseAccel * 1.45
        : isBoosting
          ? baseAccel * 1.28
          : this.empTimer > 0
            ? baseAccel * 0.45
            : baseAccel;

    // Current directional speed components
    let vFwd = this.vel.dot(fwd);
    let vLat = this.vel.dot(right);
    const speedMag = Math.hypot(vFwd, vLat);
    const speedRatio = Math.min(1.4, speedMag / 68);

    // Steering responsiveness + Part Damage Penalties (Asymmetric Engine Pull & Binder Wobble!)
    const handling = this.hull.stats.handling * (0.50 + 0.50 * binderRatio);
    const driftSteerBonus = brake && Math.abs(steer) > 0.2 ? 1.28 : 1.0;
    const maxTurnRate = (1.78 * handling) * (0.70 + Math.min(1, speedMag / 24) * 0.30) * driftSteerBonus;
    const enginePull = (rightRatio - leftRatio) * 0.42; // Damaged left pulls left (+yaw); damaged right pulls right (-yaw)
    const binderWobble = binderRatio < 0.65 ? Math.sin(elapsed * 18) * (1 - binderRatio) * 0.38 : 0;
    const oilWobble = this.oilTimer > 0 ? Math.sin(elapsed * 14) * 0.85 : 0;
    const rockWobble =
      proj.roughness > 0.55 && !this.airborne
        ? Math.sin(elapsed * 26 + this.pos.x * 0.3) * proj.roughness * speedRatio * 0.24 * this.thrusterSpec.shakeMult
        : 0;

    const spinKick = this.spinOutTimer > 0 ? this.spinOutDir * 3.2 : 0;
    const targetAngVel =
      this.spinOutTimer > 0
        ? spinKick
        : -steer * maxTurnRate + enginePull + binderWobble + oilWobble + rockWobble;
    const steerResponse = Math.abs(steer) > 0.05 ? (6.5 + 4.5 * binderRatio) : 13.0;
    this.angularVel += (targetAngVel - this.angularVel) * Math.min(1, dt * steerResponse);
    this.yaw += this.angularVel * dt;

    // Recompute basis after yaw update
    this.getForwardVec(fwd);
    this.getRightVec(right);
    vFwd = this.vel.dot(fwd);
    vLat = this.vel.dot(right);

    // Forward thrust & drag (Nitro boost also provides full forward thrust!)
    const effectiveThrottle = isBoosting ? Math.max(throttle, 1) : throttle;
    if (effectiveThrottle > 0) {
      vFwd += effectiveThrottle * accelForce * dt;
    } else if (brake || effectiveThrottle < 0) {
      vFwd -= (brake ? 58 : 36) * dt;
    }

    // Soft top-speed cap with aerodynamic drag
    if (vFwd > topSpeed) {
      vFwd -= (vFwd - topSpeed) * Math.min(1, dt * 4.2);
    }
    if (vFwd < -18) vFwd = -18;
    vFwd *= Math.exp(-0.24 * dt);

    // --- VARIABLE SLIPPERINESS & STABILIZER DAMAGE ---
    const stabGripFactor = 0.52 + 0.48 * stabRatio;
    let effectiveGrip = proj.grip * this.thrusterSpec.gripMult * stabGripFactor;
    if (this.hyperBoostTimer > 0) effectiveGrip = Math.max(effectiveGrip, 0.95);
    if (this.oilTimer > 0) effectiveGrip *= 0.22;
    if (this.spinOutTimer > 0) effectiveGrip *= 0.16;
    if (this.empTimer > 0) effectiveGrip *= 0.52;
    // Turning hard at high speed breaks traction slightly to allow controllable drifting
    if (Math.abs(steer) > 0.72 && speedRatio > 0.65) {
      effectiveGrip *= 0.82;
    }
    if (this.airborne) effectiveGrip *= 0.12;

    const latDecay = Math.exp(-effectiveGrip * 7.2 * dt);
    vLat *= latDecay;

    // Reconstruct horizontal velocity
    this.vel.copy(fwd).multiplyScalar(vFwd).addScaledVector(right, vLat);
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;

    this.speed = Math.hypot(this.vel.x, this.vel.z);
    this.driftAmount = Math.min(1, Math.abs(vLat) / Math.max(18, this.speed));

    // Clean drifting charges Boost Energy!
    if (this.driftAmount > 0.16 && !this.airborne && this.speed > 35) {
      this.boostEnergy = Math.min(100, this.boostEnergy + 20 * this.thrusterSpec.driftChargeMult * dt);
    }

    // --- HOVER SUSPENSION, JUMPS & ROUGH-TERRAIN VIBRATION ---
    const newProj = this.track.project(this.pos, this.trackT);
    const targetHover = newProj.surfaceY + 2.05;
    const heightAboveGround = this.pos.y - newProj.surfaceY;

    if (heightAboveGround > 2.75) {
      this.airborne = true;
      this.airTime += dt;
      this.vy -= 30 * dt;
    } else {
      // Mario Kart style landing mini-boost after clearing a jump ramp!
      if (this.airborne && this.airTime > 0.3) {
        this.boostEnergy = Math.min(100, this.boostEnergy + 14);
        this.hyperBoostTimer = Math.max(this.hyperBoostTimer, 0.7);
      }
      this.airTime = 0;
      this.airborne = false;
      const spring = (targetHover - this.pos.y) * 44;
      const damper = -this.vy * 8.5;
      this.vy += (spring + damper) * dt;
    }

    this.pos.y += this.vy * dt;
    if (this.pos.y < newProj.surfaceY + 0.85) {
      // Bottomed out on big bump!
      if (this.vy < -14 && this.isPlayer && callbacks.onShake) {
        callbacks.onShake(0.45);
      }
      this.pos.y = newProj.surfaceY + 0.85;
      if (this.vy < 0) this.vy *= -0.25;
    }

    // --- CANYON WALL CONTAINMENT (smooth slide!) ---
    const maxLat = newProj.halfWidth - 2.3;
    if (Math.abs(newProj.lateral) > maxLat) {
      const sign = Math.sign(newProj.lateral);
      const excess = Math.abs(newProj.lateral) - maxLat;
      this.pos.addScaledVector(newProj.sample.right, -sign * excess);

      // Push velocity inward & smoothly align nose away from wall so pod never gets stuck
      const vOut = this.vel.dot(newProj.sample.right) * sign;
      if (vOut > 0) {
        this.vel.addScaledVector(newProj.sample.right, -sign * vOut * 1.25);
        this.vel.multiplyScalar(0.92);
        const trackYaw = Math.atan2(-newProj.sample.tangent.x, -newProj.sample.tangent.z);
        let yDiff = ((trackYaw - this.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (yDiff < -Math.PI) yDiff += Math.PI * 2;
        this.yaw += yDiff * Math.min(1, dt * 6.5);
        if (vOut > 14) {
          const wallHitPt = this.pos.clone().addScaledVector(newProj.sample.right, sign * 2.5);
          this.takeDamage(vOut * 0.45, 'Vách đá hẻm núi', callbacks, wallHitPt);
          if (callbacks.onWallScrape) callbacks.onWallScrape(this, this.pos);
        }
      }
    }

    // Roughness vibration amplified if Stabilizer is damaged!
    const stabShakeMult = 1 + (1 - stabRatio) * 0.95;
    this.shakeLevel = !this.airborne
      ? newProj.roughness * speedRatio * this.thrusterSpec.shakeMult * stabShakeMult
      : 0.05;

    // Graduated, natural wispy smoke: small tight root -> spreads higher & fades smoothly without blocking vision!
    if (callbacks.dust) {
      const emitPartSmoke = (partKey, localFwd, localRight, localUp = 0.45) => {
        const hpPct = this.parts[partKey];
        if (hpPct >= 85) return;
        const dmgRatio = 1 - hpPct / 100; // 0.15 .. 1.0
        const chance = 0.12 + dmgRatio * 0.38;
        if (Math.random() > chance) return;

        const emitPos = this.pos
          .clone()
          .addScaledVector(fwd, localFwd)
          .addScaledVector(right, localRight);
        emitPos.y += localUp;

        // Interleave smaller & slightly larger wisps so it reads as a continuous rising stream
        const alt = Math.random() < 0.5 ? 0.72 : 1.18;
        const sScale = (0.28 + dmgRatio * 0.28) * alt;
        const eScale = (1.15 + dmgRatio * 1.45) * alt;
        const life = 0.65 + dmgRatio * 0.45;
        const startOpacity = 0.24 + dmgRatio * 0.34;
        const isSpark = hpPct < 25 && Math.random() < 0.20;
        const col = isSpark ? 0xff7b29 : hpPct > 55 ? 0xb5ada6 : hpPct > 25 ? 0x625a55 : 0x2a2422;
        const smokeVel = new THREE.Vector3(
          (Math.random() - 0.5) * 2.2,
          3.4 + dmgRatio * 4.2,
          (Math.random() - 0.5) * 2.2
        ).addScaledVector(fwd, -this.speed * 0.10);
        callbacks.dust.spawn(emitPos, smokeVel, col, sScale, eScale, life, startOpacity);
      };

      emitPartSmoke('leftEngine', 2.0, -1.75, 0.4);
      emitPartSmoke('rightEngine', 2.0, 1.75, 0.4);
      emitPartSmoke('binder', 2.6, 0.0, 0.4);
      emitPartSmoke('stabilizer', -1.8, (Math.random() < 0.5 ? -1 : 1) * 1.05, 0.3);
      emitPartSmoke('cockpit', -1.6, 0.0, 0.7);
    }

    // Visual roll/pitch & chassis jitter
    const targetRoll = -steer * 0.32 * Math.min(1, speedRatio) - (vLat * 0.008);
    this.roll += (targetRoll - this.roll) * Math.min(1, dt * 10);
    const targetPitch = Math.max(-0.28, Math.min(0.32, this.vy * 0.015 + (isBoosting ? 0.06 : 0)));
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 8);

    const jitterY = Math.sin(elapsed * 48) * this.shakeLevel * 0.24;
    const jitterRoll = Math.cos(elapsed * 41) * this.shakeLevel * 0.14;

    this.mesh.position.set(this.pos.x, this.pos.y + jitterY, this.pos.z);
    this.mesh.rotation.order = 'YXZ';
    this.mesh.rotation.set(this.pitch, this.yaw, this.roll + jitterRoll);

    this.visual.updateVisuals(dt, elapsed, {
      speedRatio,
      boostActive: isBoosting,
      steer,
      shieldActive: this.shieldTimer > 0,
      hitFlash: this.hitFlash,
      roughness: newProj.roughness,
    });

    // Spawn soft dust/salt wake behind turbines
    if (callbacks.dust && !this.airborne && this.speed > 20 && Math.random() < (0.28 + this.driftAmount * 0.45)) {
      const dustColor =
        newProj.biome.id === 'saltlake'
          ? 0xe8f3ff
          : isBoosting
            ? 0xffb36b
            : 0xedd0aa;
      const rearPos = this.pos.clone().addScaledVector(fwd, -2.5);
      rearPos.y -= 0.7;
      rearPos.addScaledVector(right, (Math.random() - 0.5) * 3.0);
      callbacks.dust.spawn(rearPos, new THREE.Vector3(0, 1.5, 0), dustColor, 0.35, 1.25 + this.driftAmount * 0.6, 0.45, 0.30);
    }
  }

  _updateLapProgress(newT, elapsed, callbacks) {
    // Detect crossing t = 0 finish line cleanly
    const delta = newT - this.lastT;
    if (delta < -0.55) {
      // Crossed forward from ~0.99 -> ~0.01
      if (this.totalProgress > 0.25) {
        this.lap += 1;
        if (this.lap > TRACK_CONFIG.totalLaps && !this.finished) {
          this.finished = true;
          this.finishTime = elapsed;
          if (callbacks.onFinish) callbacks.onFinish(this);
        }
      } else if (this.totalProgress < 0) {
        // First time crossing start line at race start
        this.lap = 1;
      }
    } else if (delta > 0.55) {
      // Crossed backward
      this.lap = Math.max(1, this.lap - 1);
    }

    this.lastT = newT;
    this.trackT = newT;

    // Handle initial negative offset before crossing start line for the first time
    if (this.lap === 1 && newT > 0.85 && this.totalProgress < 0.1) {
      this.totalProgress = newT - 1;
    } else {
      this.totalProgress = (this.lap - 1) + newT;
    }
  }

  applyRemoteSnapshot(snap, dt) {
    if (!this.netInitialized) {
      this.pos.set(snap.x, snap.y, snap.z);
      this.yaw = snap.yaw;
      this.netInitialized = true;
    }
    this.netTargetPos.set(snap.x, snap.y, snap.z);
    this.netTargetYaw = snap.yaw;

    this.pos.lerp(this.netTargetPos, Math.min(1, dt * 14));
    // Shortest-angle yaw lerp
    let diff = ((this.netTargetYaw - this.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    this.yaw += diff * Math.min(1, dt * 14);

    this.hp = snap.hp;
    this.lap = snap.lap;
    this.trackT = snap.t;
    this.totalProgress = snap.prog;
    this.speed = snap.spd;
    this.finished = !!snap.fin;
    this.finishTime = snap.ft || 0;
    this.shieldTimer = snap.sh ? 1 : 0;
    this.hyperBoostTimer = snap.hb ? 1 : 0;

    this.mesh.position.copy(this.pos);
    this.mesh.rotation.order = 'YXZ';
    this.mesh.rotation.set(0, this.yaw, snap.roll || 0);
    this.visual.updateVisuals(dt, performance.now() * 0.001, {
      speedRatio: Math.min(1.3, this.speed / 95),
      boostActive: !!snap.hb,
      steer: snap.steer || 0,
      shieldActive: !!snap.sh,
      hitFlash: 0,
      roughness: 0.2,
    });
  }
}

/**
 * Handles Ion bolts, Homing Thermal Rockets, and EMP/Side-Saw burst VFX!
 */
export class ProjectileManager {
  constructor(scene) {
    this.scene = scene;
    this.projectiles = [];
    this.rings = [];
  }

  spawnIonBolt(owner, pos, dir) {
    const g = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.26, 4.4, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    const aura = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 4.8, 6),
      new THREE.MeshBasicMaterial({ color: 0x2de1fc, transparent: true, opacity: 0.65 })
    );
    g.add(aura, core);
    g.position.copy(pos);
    g.lookAt(pos.clone().add(dir));
    g.rotateX(Math.PI / 2);
    this.scene.add(g);

    this.projectiles.push({
      type: 'ion',
      ownerId: owner.id,
      ownerName: owner.name,
      pos: pos.clone(),
      vel: dir.clone().multiplyScalar(128),
      life: 1.75,
      mesh: g,
      damage: 28,
    });
  }

  spawnMortarOrb(owner, pos, dir) {
    const g = new THREE.Group();
    const orb = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.95, 1),
      new THREE.MeshBasicMaterial({ color: 0xff6b2b })
    );
    addInkOutline(orb, 0.12);
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffee55 })
    );
    g.add(orb, core);
    g.position.copy(pos);
    this.scene.add(g);

    this.projectiles.push({
      type: 'mortar',
      ownerId: owner.id,
      ownerName: owner.name,
      pos: pos.clone(),
      vel: dir.clone().multiplyScalar(96),
      life: 2.1,
      mesh: g,
      damage: 55,
    });
  }

  spawnRocket(owner, target) {
    const fwd = owner.getForwardVec();
    const pos = owner.pos.clone().addScaledVector(fwd, 3.2);
    pos.y += 0.6;

    const mesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 2.4, 6),
      new THREE.MeshBasicMaterial({ color: 0xff3b30 })
    );
    mesh.position.copy(pos);
    addInkOutline(mesh, 0.1);
    this.scene.add(mesh);

    this.projectiles.push({
      type: 'rocket',
      ownerId: owner.id,
      ownerName: owner.name,
      targetId: target?.id || null,
      pos,
      vel: fwd.clone().multiplyScalar(145),
      life: 4.5,
      mesh,
      damage: 36,
    });
  }

  spawnRingEffect(pos, colorHex = 0x3ef0ff, maxRadius = 15) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 1.4, 24),
      new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(pos);
    this.scene.add(ring);
    this.rings.push({ mesh: ring, life: 0, maxLife: 0.42, maxRadius });
  }

  update(dt, racers, dust, callbacks = {}) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;

      if (p.type === 'rocket' && p.targetId) {
        const tgt = racers.find((r) => r.id === p.targetId && r.respawnTimer <= 0);
        if (tgt) {
          const desired = new THREE.Vector3().subVectors(tgt.pos, p.pos).normalize().multiplyScalar(155);
          p.vel.lerp(desired, Math.min(1, dt * 5.2));
        }
      }

      if (p.type === 'mortar') {
        p.vel.y -= 4.0 * dt;
        p.mesh.rotation.x += dt * 7;
        p.mesh.rotation.y += dt * 9;
      }

      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      if (p.type === 'rocket') {
        p.mesh.lookAt(p.pos.clone().add(p.vel));
        p.mesh.rotateX(Math.PI / 2);
      }

      let hit = false;
      const hitRadSq = p.type === 'mortar' ? 7.2 * 7.2 : 4.8 * 4.8;
      for (const r of racers) {
        if (r.id === p.ownerId || r.respawnTimer > 0) continue;
        if (r.pos.distanceToSquared(p.pos) < hitRadSq) {
          hit = true;
          if (dust) dust.burst(p.pos, p.type === 'mortar' ? 18 : 10, p.type === 'ion' ? 0x3ef0ff : 0xff5a26);
          this.spawnRingEffect(p.pos, p.type === 'ion' ? 0x2de1fc : 0xff6b2b, p.type === 'mortar' ? 14 : 6);
          if (callbacks.onProjectileHit) {
            callbacks.onProjectileHit(p, r);
          }
          break;
        }
      }

      if (hit || p.life <= 0) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const rg = this.rings[i];
      rg.life += dt;
      if (rg.life >= rg.maxLife) {
        this.scene.remove(rg.mesh);
        this.rings.splice(i, 1);
        continue;
      }
      const u = rg.life / rg.maxLife;
      const scale = 1 + u * rg.maxRadius;
      rg.mesh.scale.setScalar(scale);
      rg.mesh.material.opacity = 1 - u;
    }
  }
}

export function resolveRacerCollisions(racers, dust, callbacks = {}, dt = 0.016) {
  const radiusSum = 4.9;
  const radiusSq = radiusSum * radiusSum;

  for (let i = 0; i < racers.length; i++) {
    const a = racers[i];
    if (a.respawnTimer > 0) continue;

    for (let j = i + 1; j < racers.length; j++) {
      const b = racers[j];
      if (b.respawnTimer > 0) continue;

      const dx = b.pos.x - a.pos.x;
      const dz = b.pos.z - a.pos.z;
      const dy = Math.abs(b.pos.y - a.pos.y);
      const distSq = dx * dx + dz * dz;

      if (distSq < radiusSq && dy < 3.8) {
        const dist = Math.sqrt(distSq) || 0.01;
        const nx = dx / dist;
        const nz = dz / dist;
        const tx = -nz;
        const tz = nx;
        const overlap = radiusSum - dist;

        const wA = a.getWeight();
        const wB = b.getWeight();
        const totalW = wA + wB;

        // Heavy mass-weighted shoving separation ("tì đè")
        a.pos.x -= nx * overlap * (wB / totalW);
        a.pos.z -= nz * overlap * (wB / totalW);
        b.pos.x += nx * overlap * (wA / totalW);
        b.pos.z += nz * overlap * (wA / totalW);

        // Relative velocity along normal & contact tangent (for hull-to-hull friction!)
        const rvx = b.vel.x - a.vel.x;
        const rvz = b.vel.z - a.vel.z;
        const velAlongNormal = rvx * nx + rvz * nz;
        const velAlongTangent = rvx * tx + rvz * tz;

        // Heavy low-restitution impact (0.22 -> grounded metal shove instead of bouncy ball!)
        if (velAlongNormal < 0) {
          const restitution = 0.22;
          const jImp = (-(1 + restitution) * velAlongNormal) / (1 / wA + 1 / wB);

          if (!a.isRemote) {
            a.vel.x -= (jImp / wA) * nx;
            a.vel.z -= (jImp / wA) * nz;
          }
          if (!b.isRemote) {
            b.vel.x += (jImp / wB) * nx;
            b.vel.z += (jImp / wB) * nz;
          }
        }

        // Hull-to-hull sliding friction & sustained pushing ("ma sát & tì đè")
        const fricImp = (velAlongTangent * Math.min(0.45, dt * 8.0)) / (1 / wA + 1 / wB);
        if (!a.isRemote) {
          a.vel.x += (fricImp / wA) * tx;
          a.vel.z += (fricImp / wA) * tz;
        }
        if (!b.isRemote) {
          b.vel.x -= (fricImp / wB) * tx;
          b.vel.z -= (fricImp / wB) * tz;
        }

        const impact = Math.abs(velAlongNormal);
        const mid = new THREE.Vector3(
          (a.pos.x + b.pos.x) * 0.5,
          (a.pos.y + b.pos.y) * 0.5,
          (a.pos.z + b.pos.z) * 0.5
        );
        if (impact > 4 || overlap > 0.22) {
          if (dust && Math.random() < 0.45) dust.burst(mid, 3, 0xffd166);
          if (callbacks.onCollision) {
            callbacks.onCollision(a, b, impact, mid, dt);
          }
        }
      }
    }
  }
}

export function getRandomCardId() {
  return CARD_KEYS[Math.floor(Math.random() * CARD_KEYS.length)];
}

export function getCardMeta(cardId) {
  return REWARD_CARDS[cardId] || REWARD_CARDS.hyperboost;
}
