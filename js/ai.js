import * as THREE from 'three';

export class BotController {
  constructor(racer, skill = 0.88, laneBias = 0) {
    this.racer = racer;
    this.skill = skill; // 0.72..1.05
    this.laneBias = laneBias; // -0.45..+0.45
    this.laneTimer = 2 + Math.random() * 4;
    this.cardDecisionTimer = 1.5;
  }

  update(dt, track, allRacers, playerRacer, actions) {
    const r = this.racer;
    if (r.respawnTimer > 0 || r.finished) {
      r.input = { throttle: 0, steer: 0, boost: false, brake: false };
      return;
    }

    this.laneTimer -= dt;
    if (this.laneTimer <= 0) {
      this.laneTimer = 2.5 + Math.random() * 3.5;
      this.laneBias = (Math.random() - 0.5) * 0.72;
    }

    // Look ahead along track spline
    const lookAheadT = (r.trackT + 0.016) % 1;
    const targetSample = track.sampleAt(lookAheadT);

    // Avoid traps ahead if visible
    let avoidLat = 0;
    for (const tr of track.traps) {
      if (tr.cooldown > 0) continue;
      if (tr.type === 'laser' && !tr.active) continue;
      const dSq = tr.pos.distanceToSquared(r.pos);
      if (dSq < 42 * 42) {
        if (tr.type === 'laser') {
          const beamLat = tr.currentLat ?? 0;
          avoidLat += beamLat >= 0 ? -0.7 : 0.7;
        } else {
          const diff = new THREE.Vector3().subVectors(tr.pos, targetSample.pos);
          const trLat = diff.dot(targetSample.right);
          avoidLat += trLat > 0 ? -0.55 : 0.55;
        }
      }
    }

    const desiredLat = Math.max(-0.78, Math.min(0.78, this.laneBias + avoidLat)) * (targetSample.width * 0.5);
    let targetPos = targetSample.pos.clone().addScaledVector(targetSample.right, desiredLat);

    // If out of ammo, steer toward nearby ammo depot
    if (r.ammo <= 0) {
      for (const ad of track.ammoDepots || []) {
        if (ad.cooldown > 0) continue;
        if (ad.pos.distanceToSquared(r.pos) < 55 * 55) {
          targetPos = ad.pos.clone();
          break;
        }
      }
    }

    const toTarget = new THREE.Vector3().subVectors(targetPos, r.pos);
    const desiredYaw = Math.atan2(-toTarget.x, -toTarget.z);
    let yawDiff = ((desiredYaw - r.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (yawDiff < -Math.PI) yawDiff += Math.PI * 2;

    // Note: in physics.js, negative steer turns right? Wait:
    // Let's check physics.js:
    // this.angularVel += ((-steer * steerPower) - ...) * dt;
    // Wait: yaw=0 faces -Z. Turning LEFT (+yaw) means steer < 0, turning RIGHT (-yaw) means steer > 0!
    // Let's double check!
    // If steer = -1 (Left arrow / A): -steer = +1 -> angularVel > 0 -> yaw increases!
    // Forward = (-sin(yaw), 0, -cos(yaw)). When yaw = +0.1, forward = (-0.1, 0, -0.99) -> points toward -X (LEFT)!
    // YES! So steer = -1 is LEFT (+yaw), steer = +1 is RIGHT (-yaw)!
    // Therefore to reach yawDiff > 0 (target is to the LEFT), steer must be NEGATIVE!
    const steer = Math.max(-1, Math.min(1, -yawDiff * 1.35));

    // Moderate throttle slightly on Salt Lake sharp turns or heavy boulder turns
    let throttle = this.skill;
    if (r.biomeId === 'saltlake' && Math.abs(yawDiff) > 0.35) {
      throttle = 0.72;
    }

    // Gentle rubber-band so bots stay fun to battle
    if (playerRacer && !playerRacer.finished) {
      const gap = playerRacer.totalProgress - r.totalProgress;
      if (gap > 0.08) throttle = Math.min(1.06, throttle + 0.14);
      else if (gap < -0.14) throttle = Math.max(0.76, throttle - 0.14);
    }

    const boost = r.boostEnergy > 45 && Math.abs(yawDiff) < 0.18 && r.roughness < 0.75;
    r.input = { throttle, steer, boost, brake: false };

    // Combat AI: fire equipped weapon when rival is nearby & has ammo
    if (r.weaponCooldown <= 0 && r.ammo > 0) {
      const fwd = r.getForwardVec();
      for (const other of allRacers) {
        if (other.id === r.id || other.respawnTimer > 0) continue;
        const toOther = new THREE.Vector3().subVectors(other.pos, r.pos);
        const dist = toOther.length();
        if ((r.loadout.weapon === 'ion' || r.loadout.weapon === 'mortar') && dist < 85 && toOther.normalize().dot(fwd) > 0.94) {
          actions.fireWeapon(r);
          break;
        } else if (r.loadout.weapon === 'sidesaw' && dist < 10.5) {
          actions.fireWeapon(r);
          break;
        } else if (r.loadout.weapon === 'emp' && dist < 15.5) {
          actions.fireWeapon(r);
          break;
        }
      }
    }

    // Card AI: use held card tactically
    this.cardDecisionTimer -= dt;
    if (r.cards.length > 0 && this.cardDecisionTimer <= 0) {
      this.cardDecisionTimer = 1.6 + Math.random() * 2.0;
      const c = r.cards[0];
      if (c === 'repair' && r.hp < r.maxHp * 0.65) actions.useCard(r, 0);
      else if (c === 'hyperboost' && Math.abs(yawDiff) < 0.2) actions.useCard(r, 0);
      else if (c === 'shield' && r.hp < r.maxHp * 0.8) actions.useCard(r, 0);
      else if (c === 'rocket' || c === 'siphon' || c === 'dropmine') actions.useCard(r, 0);
    }
  }
}
