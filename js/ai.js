import * as THREE from 'three';

export class BotController {
  constructor(racer, skill = 0.88, laneBias = 0) {
    this.racer = racer;
    this.skill = skill;
    this.laneBias = laneBias;
    this.laneTimer = 2 + Math.random() * 4;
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
      this.laneBias = (Math.random() - 0.5) * 0.68;
    }

    const lookAheadT = (r.trackT + 0.014) % 1;
    const targetSample = track.sampleAt(lookAheadT);

    // Avoid hard barriers ahead
    let avoidLat = 0;
    for (const tr of track.traps) {
      if (tr.pos.distanceToSquared(r.pos) < 48 * 48) {
        const diff = new THREE.Vector3().subVectors(tr.pos, targetSample.pos);
        const trLat = diff.dot(targetSample.right);
        avoidLat += trLat > 0 ? -0.45 : 0.45;
      }
    }

    const desiredLat = Math.max(-0.78, Math.min(0.78, this.laneBias + avoidLat)) * (targetSample.width * 0.5);
    let targetPos = targetSample.pos.clone().addScaledVector(targetSample.right, desiredLat);

    // If low/out of ammo, steer toward nearby ammo depot
    if (r.ammo <= 0) {
      for (const ad of track.ammoDepots || []) {
        if (ad.cooldown > 0) continue;
        if (ad.pos.distanceToSquared(r.pos) < 80 * 80) {
          targetPos = ad.pos.clone();
          break;
        }
      }
    }

    const toTarget = new THREE.Vector3().subVectors(targetPos, r.pos);
    const desiredYaw = Math.atan2(-toTarget.x, -toTarget.z);
    let yawDiff = ((desiredYaw - r.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (yawDiff < -Math.PI) yawDiff += Math.PI * 2;

    const steer = Math.max(-1, Math.min(1, -yawDiff * 1.45));

    let throttle = this.skill;
    if (r.biomeId === 'saltlake' && Math.abs(yawDiff) > 0.35) {
      throttle = 0.78;
    }

    // Keep pack tight & interactive!
    if (playerRacer && !playerRacer.finished) {
      const gap = playerRacer.totalProgress - r.totalProgress;
      if (gap > 0.04) throttle = Math.min(1.06, throttle + 0.14);
      else if (gap < -0.06) throttle = Math.max(0.76, throttle - 0.15);
    }

    const boost = r.boostEnergy > 52 && Math.abs(yawDiff) < 0.18 && r.roughness < 0.75;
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
        } else if (r.loadout.weapon === 'sidesaw' && dist < 11.2) {
          actions.fireWeapon(r);
          break;
        } else if (r.loadout.weapon === 'emp' && dist < 16.5) {
          actions.fireWeapon(r);
          break;
        }
      }
    }
  }
}
