import * as THREE from 'three';
import {
  BOT_NAMES,
  ENERGY_SWATCHES,
  LOADOUT_ARMOR,
  LOADOUT_COCKPIT,
  LOADOUT_THRUSTER,
  LOADOUT_WEAPON,
  PAINT_SWATCHES,
  POD_HULLS,
  RACER_COLORS,
  TRACK_CONFIG,
} from './config.js';
import { createSkyEnvironment } from './toon.js';
import { podAudio } from './audio.js';
import { RaceTrack } from './track.js';
import { ComicDustSystem, createGaragePitBay, createPodracerMesh } from './models.js';
import {
  ProjectileManager,
  RacerEntity,
  getCardMeta,
  getRandomCardId,
  resolveRacerCollisions,
} from './physics.js';
import { BotController } from './ai.js';
import { PodNetwork } from './network.js';

// --- DOM REFERENCES ---
const container = document.getElementById('canvas-container');
const lobbyOverlay = document.getElementById('lobby-overlay');
const raceHud = document.getElementById('race-hud');
const resultsOverlay = document.getElementById('results-overlay');

const playerNameInput = document.getElementById('player-name-input');
const hullSelector = document.getElementById('hull-selector');
const paintSelector = document.getElementById('paint-selector');
const energySelector = document.getElementById('energy-selector');
const cockpitSelector = document.getElementById('cockpit-selector');
const armorSelector = document.getElementById('armor-selector');
const weaponSelector = document.getElementById('weapon-selector');
const thrusterSelector = document.getElementById('thruster-selector');

const statSpeedEl = document.getElementById('stat-speed');
const statAccelEl = document.getElementById('stat-accel');
const statGripEl = document.getElementById('stat-grip');
const statRamEl = document.getElementById('stat-ram');
const statStabEl = document.getElementById('stat-stab');

const soloBotCount = document.getElementById('solo-bot-count');
const soloDifficulty = document.getElementById('solo-difficulty');
const btnStartSolo = document.getElementById('btn-start-solo');

const btnCreateRoom = document.getElementById('btn-create-room');
const hostFillBots = document.getElementById('host-fill-bots');
const hostRoomInfo = document.getElementById('host-room-info');
const hostRoomCodeEl = document.getElementById('host-room-code');
const hostStatusEl = document.getElementById('host-status');
const hostPlayerList = document.getElementById('host-player-list');
const btnCopyLink = document.getElementById('btn-copy-link');
const btnHostStart = document.getElementById('btn-host-start');

const joinCodeInput = document.getElementById('join-code-input');
const btnJoinRoom = document.getElementById('btn-join-room');
const joinStatusEl = document.getElementById('join-status');
const joinPlayerList = document.getElementById('join-player-list');

const hudRank = document.getElementById('hud-rank');
const hudTotal = document.getElementById('hud-total');
const hudLap = document.getElementById('hud-lap');
const hudTimer = document.getElementById('hud-timer');
const hudBiome = document.getElementById('hud-biome');
const hudFeed = document.getElementById('hud-feed');
const countdownBanner = document.getElementById('countdown-banner');
const minimapCanvas = document.getElementById('minimap-canvas');
const minimapCtx = minimapCanvas.getContext('2d');

const barHp = document.getElementById('bar-hp');
const txtHp = document.getElementById('txt-hp');
const barBoost = document.getElementById('bar-boost');
const txtBoost = document.getElementById('txt-boost');
const btnFireWeapon = document.getElementById('btn-fire-weapon');
const txtWeaponName = document.getElementById('txt-weapon-name');
const txtWeaponCd = document.getElementById('txt-weapon-cd');
const surfaceAlerts = document.getElementById('surface-alerts');
const cardSlotEls = [document.getElementById('card-slot-0'), document.getElementById('card-slot-1')];
const hudSpeed = document.getElementById('hud-speed');
const hudGrip = document.getElementById('hud-grip');
const hudShake = document.getElementById('hud-shake');
const speedLinesEl = document.getElementById('speed-lines');
const targetLockEl = document.getElementById('target-lock');
const targetLockNameEl = document.getElementById('target-lock-name');
const hitmarkerEl = document.getElementById('hitmarker');

let hitmarkerTimeout = null;
function triggerHitmarker(text = '✕ TRÚNG!') {
  if (!hitmarkerEl) return;
  hitmarkerEl.textContent = text;
  hitmarkerEl.classList.remove('hidden');
  clearTimeout(hitmarkerTimeout);
  hitmarkerTimeout = setTimeout(() => hitmarkerEl.classList.add('hidden'), 260);
}

const btnMute = document.getElementById('btn-mute');
const btnExitRace = document.getElementById('btn-exit-race');
const resultsList = document.getElementById('results-list');
const btnPlayAgain = document.getElementById('btn-play-again');
const btnBackGarage = document.getElementById('btn-back-garage');

// --- RENDERER & SCENE (WITH REAL-TIME SUN SHADOWS!) ---
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xf7d7a3, 280, 2600);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.4, 5000);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

const skyEnv = createSkyEnvironment(scene);
const track = new RaceTrack(scene);
const dust = new ComicDustSystem(scene, 140);
const projectiles = new ProjectileManager(scene);

// --- PLAYER PROFILE & GARAGE STATE ---
const myProfile = {
  name: playerNameInput.value || 'Skywalker-99',
  hullId: POD_HULLS[0].id,
  paintId: PAINT_SWATCHES[0].id,
  colorHex: PAINT_SWATCHES[0].hex,
  accentHex: PAINT_SWATCHES[0].accent,
  loadout: {
    armor: LOADOUT_ARMOR[0].id,
    weapon: LOADOUT_WEAPON[0].id,
    thruster: LOADOUT_THRUSTER[0].id,
    cockpit: LOADOUT_COCKPIT[0].id,
    energyColor: ENERGY_SWATCHES[0].hex,
  },
};

// Interactive 3D Hangar Pit-Bay & Orbit Camera
const hangarStagePos = track.sampleAt(0.015).pos.clone();
const pitBay = createGaragePitBay();
pitBay.position.copy(hangarStagePos);
scene.add(pitBay);

let garagePreview = null;
const garageCam = {
  azimuth: 0.62,
  targetAzimuth: 0.62,
  elevation: 0.32,
  targetElevation: 0.32,
  distance: 9.6,
  targetDistance: 9.6,
  lookOffset: new THREE.Vector3(1.1, 2.2, 0),
  targetLookOffset: new THREE.Vector3(1.1, 2.2, 0),
  autoSpin: true,
  dragging: false,
  lastX: 0,
  lastY: 0,
  snapPulse: 0,
};

const CAM_PRESETS = {
  overview: { az: 0.62, el: 0.32, dist: 9.8, look: [1.1, 2.2, 0], spin: true },
  armor: { az: 2.75, el: 0.24, dist: 6.8, look: [0.6, 2.0, -2.2], spin: false },
  weapon: { az: 1.55, el: 0.22, dist: 7.0, look: [0.6, 1.9, -0.8], spin: false },
  thruster: { az: 0.42, el: 0.26, dist: 7.2, look: [0.7, 2.0, 1.1], spin: false },
};

function setGarageCameraPreset(presetName) {
  const p = CAM_PRESETS[presetName] || CAM_PRESETS.overview;
  garageCam.targetAzimuth = p.az;
  garageCam.targetElevation = p.el;
  garageCam.targetDistance = p.dist;
  garageCam.targetLookOffset.set(p.look[0], p.look[1], p.look[2]);
  garageCam.autoSpin = p.spin;

  document.querySelectorAll('.cam-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.cam === presetName);
  });
}

// Mouse & Touch Orbit Drag on 3D Canvas while in Garage
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (raceState.active) return;
  garageCam.dragging = true;
  garageCam.autoSpin = false;
  garageCam.lastX = e.clientX;
  garageCam.lastY = e.clientY;
});
window.addEventListener('pointermove', (e) => {
  if (!garageCam.dragging || raceState.active) return;
  const dx = e.clientX - garageCam.lastX;
  const dy = e.clientY - garageCam.lastY;
  garageCam.lastX = e.clientX;
  garageCam.lastY = e.clientY;
  garageCam.targetAzimuth -= dx * 0.009;
  garageCam.targetElevation = Math.max(0.1, Math.min(0.95, garageCam.targetElevation + dy * 0.006));
});
window.addEventListener('pointerup', () => {
  garageCam.dragging = false;
});
renderer.domElement.addEventListener(
  'wheel',
  (e) => {
    if (raceState.active) return;
    garageCam.targetDistance = Math.max(5.5, Math.min(14.5, garageCam.targetDistance + e.deltaY * 0.005));
  },
  { passive: true }
);

document.querySelectorAll('.cam-btn').forEach((btn) => {
  btn.addEventListener('click', () => setGarageCameraPreset(btn.dataset.cam));
});

function updateStatBarsUI() {
  const hull = POD_HULLS.find((h) => h.id === myProfile.hullId) || POD_HULLS[0];
  const armor = LOADOUT_ARMOR.find((a) => a.id === myProfile.loadout.armor) || LOADOUT_ARMOR[0];
  const thruster = LOADOUT_THRUSTER.find((t) => t.id === myProfile.loadout.thruster) || LOADOUT_THRUSTER[0];

  const speedPct = Math.min(100, Math.round(hull.stats.topSpeed * thruster.topSpeedMult * 82));
  const accelPct = Math.min(100, Math.round(hull.stats.accel * armor.accelMult * 80));
  const gripPct = Math.min(100, Math.round(hull.stats.handling * thruster.gripMult * 76));
  const ramPct = Math.min(100, Math.round((hull.stats.weight + armor.weightBonus) * armor.ramDmgMult * 46));
  const stabPct = Math.min(100, Math.round((1.45 - thruster.shakeMult) * 95));

  statSpeedEl.style.width = `${speedPct}%`;
  statAccelEl.style.width = `${accelPct}%`;
  statGripEl.style.width = `${gripPct}%`;
  statRamEl.style.width = `${ramPct}%`;
  statStabEl.style.width = `${stabPct}%`;
}

function rebuildGaragePreview(withAttachEffect = false) {
  if (garagePreview) {
    scene.remove(garagePreview.root);
  }
  const hull = POD_HULLS.find((h) => h.id === myProfile.hullId) || POD_HULLS[0];
  garagePreview = createPodracerMesh(hull, myProfile.colorHex, myProfile.loadout, myProfile.accentHex);
  garagePreview.root.position.copy(hangarStagePos);
  garagePreview.root.position.y += 2.3;
  scene.add(garagePreview.root);

  pitBay.visible = true;
  updateStatBarsUI();

  if (withAttachEffect) {
    podAudio.init();
    podAudio.playAttachPart();
    garageCam.snapPulse = 0.28;
    const sparkPos = hangarStagePos.clone();
    sparkPos.y += 2.3;
    dust.burst(sparkPos, 8, myProfile.loadout.energyColor);
  }
}

// --- GARAGE SELECTOR RENDERERS ---
function buildOptionGrid(containerEl, items, currentId, onSelect, renderSub) {
  containerEl.innerHTML = '';
  for (const item of items) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `opt-card ${item.id === currentId ? 'selected' : ''}`;
    btn.innerHTML = `
      <div class="opt-title">${item.icon ? `<span>${item.icon}</span>` : ''}<span>${item.name}</span></div>
      <div class="opt-sub">${renderSub(item)}</div>
    `;
    btn.addEventListener('click', () => {
      onSelect(item.id);
      buildOptionGrid(containerEl, items, item.id, onSelect, renderSub);
      rebuildGaragePreview(true);
      network.updateMyProfile(myProfile);
    });
    containerEl.appendChild(btn);
  }
}

function buildPaintSwatches() {
  paintSelector.innerHTML = '';
  for (const sw of PAINT_SWATCHES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.title = sw.name;
    btn.className = `paint-swatch ${sw.id === myProfile.paintId ? 'selected' : ''}`;
    const c1 = `#${sw.hex.toString(16).padStart(6, '0')}`;
    const c2 = `#${sw.accent.toString(16).padStart(6, '0')}`;
    btn.style.background = `linear-gradient(135deg, ${c1} 58%, ${c2} 58%)`;
    btn.addEventListener('click', () => {
      myProfile.paintId = sw.id;
      myProfile.colorHex = sw.hex;
      myProfile.accentHex = sw.accent;
      buildPaintSwatches();
      rebuildGaragePreview(true);
      network.updateMyProfile(myProfile);
    });
    paintSelector.appendChild(btn);
  }
}

function buildEnergySwatches() {
  energySelector.innerHTML = '';
  for (const sw of ENERGY_SWATCHES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.title = sw.name;
    btn.className = `paint-swatch ${sw.hex === myProfile.loadout.energyColor ? 'selected' : ''}`;
    const c1 = `#${sw.hex.toString(16).padStart(6, '0')}`;
    btn.style.background = `radial-gradient(circle, #ffffff 12%, ${c1} 70%)`;
    btn.addEventListener('click', () => {
      myProfile.loadout.energyColor = sw.hex;
      buildEnergySwatches();
      rebuildGaragePreview(true);
      network.updateMyProfile(myProfile);
    });
    energySelector.appendChild(btn);
  }
}

function initGarageUI() {
  buildOptionGrid(
    hullSelector,
    POD_HULLS,
    myProfile.hullId,
    (id) => {
      myProfile.hullId = id;
      setGarageCameraPreset('overview');
    },
    (h) => `${h.subtitle} • HP ${h.stats.maxHp}`
  );
  buildPaintSwatches();
  buildEnergySwatches();
  buildOptionGrid(
    cockpitSelector,
    LOADOUT_COCKPIT,
    myProfile.loadout.cockpit,
    (id) => {
      myProfile.loadout.cockpit = id;
      setGarageCameraPreset('thruster');
    },
    (c) => c.desc
  );
  buildOptionGrid(
    armorSelector,
    LOADOUT_ARMOR,
    myProfile.loadout.armor,
    (id) => {
      myProfile.loadout.armor = id;
      setGarageCameraPreset('armor');
    },
    (a) => a.desc
  );
  buildOptionGrid(
    weaponSelector,
    LOADOUT_WEAPON,
    myProfile.loadout.weapon,
    (id) => {
      myProfile.loadout.weapon = id;
      setGarageCameraPreset('weapon');
    },
    (w) => w.desc
  );
  buildOptionGrid(
    thrusterSelector,
    LOADOUT_THRUSTER,
    myProfile.loadout.thruster,
    (id) => {
      myProfile.loadout.thruster = id;
      setGarageCameraPreset('thruster');
    },
    (t) => t.desc
  );
}

playerNameInput.addEventListener('input', () => {
  myProfile.name = playerNameInput.value.trim() || 'PodRacer';
  network.updateMyProfile(myProfile);
});

// Drawer top tabs (Customize vs Play/Online)
document.querySelectorAll('.drawer-tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.drawer-tab').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.drawer-body').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`drawer-${btn.dataset.drawer}`).classList.add('active');
  });
});

// Sub-mode tabs (Solo / Host / Join)
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach((c) => c.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
  });
});

// --- NETWORKING (PeerJS WebRTC) ---
const network = new PodNetwork();
let isOnlineRace = false;

function renderLobbyPlayers(listEl, players) {
  listEl.innerHTML = '';
  for (const p of players) {
    const li = document.createElement('li');
    const hull = POD_HULLS.find((h) => h.id === p.hullId)?.name || p.hullId;
    li.innerHTML = `<span>${p.isHost ? '👑 ' : '🏎️ '}${p.name}</span><span>${hull}</span>`;
    listEl.appendChild(li);
  }
}

network.onStatus = (txt) => {
  hostStatusEl.textContent = txt;
  joinStatusEl.textContent = txt;
};

network.onError = (err) => {
  hostStatusEl.textContent = `❌ ${err}`;
  joinStatusEl.textContent = `❌ ${err}`;
};

network.onLobbyUpdate = (players, roomCode) => {
  hostRoomCodeEl.textContent = roomCode;
  renderLobbyPlayers(hostPlayerList, players);
  renderLobbyPlayers(joinPlayerList, players);
};

network.onRaceStart = (roster) => {
  isOnlineRace = true;
  startRaceWithRoster(roster);
};

network.onStatePacket = (pkt) => {
  if (!raceState.active) return;
  const r = raceState.racers.find((x) => x.id === pkt.id);
  if (r && r.isRemote) {
    r._latestNetSnap = pkt;
  }
};

network.onGameEvent = (ev) => {
  if (!raceState.active) return;
  const actor = raceState.racers.find((x) => x.id === ev.actorId);
  if (ev.kind === 'fire_weapon' && actor) {
    executeWeaponEffects(actor, false);
  } else if (ev.kind === 'use_card' && actor) {
    executeCardEffects(actor, ev.cardId, ev.targetId, false);
  } else if (ev.kind === 'spawn_trap') {
    track.spawnDynamicTrap(ev.trapType, new THREE.Vector3(ev.x, ev.y, ev.z), ev.t);
  } else if (ev.kind === 'hit_racer') {
    const target = raceState.racers.find((x) => x.id === ev.targetId);
    if (target && !target.isRemote) {
      target.takeDamage(ev.dmg, ev.source, raceCallbacks);
      if (ev.emp) target.empTimer = Math.max(target.empTimer, ev.emp);
      if (ev.vy) target.vy += ev.vy;
      if (target.isPlayer) {
        podAudio.playCrash(ev.dmg > 20);
        showFeed(`💥 Bạn bị ${ev.source} tấn công (-${Math.round(ev.dmg)} HP)!`);
      }
    }
  }
};

btnCreateRoom.addEventListener('click', () => {
  podAudio.init();
  hostRoomInfo.classList.remove('hidden');
  network.hostRoom(myProfile, hostFillBots.checked);
});

hostFillBots.addEventListener('change', () => {
  network.setFillBots(hostFillBots.checked);
});

btnCopyLink.addEventListener('click', () => {
  const url = `${location.origin}${location.pathname}?room=${network.roomCode}`;
  navigator.clipboard?.writeText(url).then(() => {
    btnCopyLink.textContent = '✅ Đã Copy!';
    setTimeout(() => (btnCopyLink.textContent = '📋 Copy Link'), 1600);
  });
});

btnJoinRoom.addEventListener('click', () => {
  podAudio.init();
  const code = joinCodeInput.value.trim();
  if (!code) {
    joinStatusEl.textContent = '⚠️ Hãy nhập mã phòng!';
    return;
  }
  network.joinRoom(code, myProfile);
});

btnHostStart.addEventListener('click', () => {
  if (!network.isHost) return;
  const roster = buildOnlineRoster();
  network.hostStartRace(roster);
});

// Auto-switch to Join tab if URL contains ?room=
const urlRoom = new URLSearchParams(location.search).get('room');
if (urlRoom) {
  document.querySelector('[data-drawer="play"]').click();
  document.querySelector('[data-tab="join"]').click();
  joinCodeInput.value = urlRoom.toUpperCase();
}

// --- RACE STATE ---
const raceState = {
  active: false,
  started: false,
  countdown: 0,
  elapsed: 0,
  racers: [],
  bots: [],
  player: null,
  lastRoster: null,
  camShake: 0,
  netSendAccum: 0,
  feedTimeout: null,
};

function showFeed(msg) {
  hudFeed.textContent = msg;
  hudFeed.classList.remove('hidden');
  clearTimeout(raceState.feedTimeout);
  raceState.feedTimeout = setTimeout(() => {
    hudFeed.classList.add('hidden');
  }, 2600);
}

const raceCallbacks = {
  dust,
  onShake: (amt) => {
    raceState.camShake = Math.min(1.6, raceState.camShake + amt);
  },
  onWallScrape: (racer, pos) => {
    dust.burst(pos, 4, 0xffd166);
    if (racer.isPlayer) podAudio.playCrash(false);
  },
  onWreck: (racer, sourceName) => {
    dust.burst(racer.pos, 18, 0xff595e);
    if (racer.isPlayer) {
      podAudio.playCrash(true);
      showFeed(`💥 TÀU HỎNG! (${sourceName || 'Va chạm'}) — Đang sửa chữa khẩn cấp...`);
    } else {
      showFeed(`🔥 ${racer.name} đã nổ máy giữa đường!`);
    }
  },
  onFinish: (racer) => {
    if (racer.isPlayer) {
      showFeed(`🏁 HOÀN THÀNH! Hạng ${racer.rank}/${raceState.racers.length}!`);
      setTimeout(showResultsOverlay, 1100);
    }
  },
  onCollision: (a, b, impact) => {
    const aIsLocal = a.isPlayer || (a.isBot && (!isOnlineRace || network.isHost));
    const bIsLocal = b.isPlayer || (b.isBot && (!isOnlineRace || network.isHost));

    if (a.isPlayer || b.isPlayer) {
      podAudio.playCrash(impact > 24);
      raceCallbacks.onShake(Math.min(1.1, impact * 0.03));
    }

    const baseDmg = Math.min(28, impact * 0.68);
    if (bIsLocal && a.shieldTimer <= 0) {
      const dmgToB = baseDmg * a.armorSpec.ramDmgMult * b.armorSpec.selfDmgMult;
      b.takeDamage(dmgToB, a.name, raceCallbacks);
    }
    if (aIsLocal && b.shieldTimer <= 0) {
      const dmgToA = baseDmg * b.armorSpec.ramDmgMult * a.armorSpec.selfDmgMult;
      a.takeDamage(dmgToA, b.name, raceCallbacks);
    }
    if (a.shieldTimer > 0 && !b.isRemote) {
      b.vel.addScaledVector(b.pos.clone().sub(a.pos).normalize(), 24);
    }
    if (b.shieldTimer > 0 && !a.isRemote) {
      a.vel.addScaledVector(a.pos.clone().sub(b.pos).normalize(), 24);
    }
  },
  onProjectileHit: (proj, target) => {
    if (target.isRemote) return;
    const dmg = target.takeDamage(proj.damage, proj.ownerName, raceCallbacks);
    if (proj.type === 'ion') {
      target.vel.multiplyScalar(0.84);
    } else if (proj.type === 'mortar') {
      const pushDir = target.pos.clone().sub(proj.pos).setY(0).normalize();
      target.vel.addScaledVector(pushDir, 24);
      target.vel.multiplyScalar(0.68);
      target.vy = 6.5;
      // Splash nearby rivals within 7.5m
      for (const other of raceState.racers) {
        if (other.id === target.id || other.id === proj.ownerId || other.isRemote || other.respawnTimer > 0) continue;
        if (other.pos.distanceTo(proj.pos) < 7.5) {
          other.takeDamage(proj.damage * 0.6, proj.ownerName, raceCallbacks);
          other.vel.addScaledVector(other.pos.clone().sub(proj.pos).setY(0).normalize(), 18);
        }
      }
    } else if (proj.type === 'rocket') {
      target.vy = 11;
      target.vel.multiplyScalar(0.62);
    }
    if (target.isPlayer) {
      podAudio.playCrash(true);
      const label = proj.type === 'rocket' ? 'Tên Lửa' : proj.type === 'mortar' ? 'Đại Bác Plasma' : 'Pháo Ion';
      showFeed(`🎯 Trúng ${label} từ ${proj.ownerName} (-${Math.round(dmg)} HP)!`);
    } else if (proj.ownerId === raceState.player?.id) {
      podAudio.playHitConfirm();
      triggerHitmarker(`✕ -${Math.round(dmg)}`);
      showFeed(`🎯 Bắn trúng ${target.name} (-${Math.round(dmg)} HP)!`);
    }
  },
};

function clearCurrentRace() {
  for (const r of raceState.racers) {
    scene.remove(r.mesh);
  }
  raceState.racers = [];
  raceState.bots = [];
  raceState.player = null;
  raceState.active = false;
  raceState.started = false;
}

function buildSoloRoster() {
  const count = parseInt(soloBotCount.value, 10) || 5;
  const skill = parseFloat(soloDifficulty.value) || 0.96;
  const roster = [
    {
      id: 'local_player',
      name: myProfile.name,
      hullId: myProfile.hullId,
      loadout: { ...myProfile.loadout },
      color: myProfile.colorHex,
      accentColor: myProfile.accentHex,
      isHuman: true,
      ownerPeerId: 'local',
    },
  ];

  for (let i = 0; i < count; i++) {
    const hull = POD_HULLS[(i + 1) % POD_HULLS.length];
    roster.push({
      id: `bot_${i}`,
      name: BOT_NAMES[i % BOT_NAMES.length],
      hullId: hull.id,
      loadout: {
        armor: LOADOUT_ARMOR[i % LOADOUT_ARMOR.length].id,
        weapon: LOADOUT_WEAPON[i % LOADOUT_WEAPON.length].id,
        thruster: LOADOUT_THRUSTER[i % LOADOUT_THRUSTER.length].id,
        cockpit: LOADOUT_COCKPIT[i % LOADOUT_COCKPIT.length].id,
        energyColor: ENERGY_SWATCHES[i % ENERGY_SWATCHES.length].hex,
      },
      color: RACER_COLORS[(i + 1) % RACER_COLORS.length],
      accentColor: hull.accent,
      isHuman: false,
      skill: skill - 0.04 + (i % 3) * 0.04,
    });
  }
  return roster;
}

function buildOnlineRoster() {
  const roster = network.lobbyPlayers.map((p, idx) => ({
    id: p.id,
    name: p.name,
    hullId: p.hullId,
    loadout: p.loadout,
    color: p.colorHex ?? RACER_COLORS[idx % RACER_COLORS.length],
    accentColor: p.accentHex ?? 0xf6c945,
    isHuman: true,
    ownerPeerId: p.id,
  }));

  if (network.fillBots) {
    let botIdx = 0;
    while (roster.length < 6) {
      const hull = POD_HULLS[roster.length % POD_HULLS.length];
      roster.push({
        id: `bot_${botIdx}`,
        name: BOT_NAMES[botIdx % BOT_NAMES.length],
        hullId: hull.id,
        loadout: {
          armor: LOADOUT_ARMOR[botIdx % LOADOUT_ARMOR.length].id,
          weapon: LOADOUT_WEAPON[botIdx % LOADOUT_WEAPON.length].id,
          thruster: LOADOUT_THRUSTER[botIdx % LOADOUT_THRUSTER.length].id,
          cockpit: LOADOUT_COCKPIT[botIdx % LOADOUT_COCKPIT.length].id,
          energyColor: ENERGY_SWATCHES[botIdx % ENERGY_SWATCHES.length].hex,
        },
        color: RACER_COLORS[roster.length % RACER_COLORS.length],
        accentColor: hull.accent,
        isHuman: false,
        skill: 0.94,
      });
      botIdx++;
    }
  }
  return roster;
}

function startRaceWithRoster(roster) {
  podAudio.init();
  clearCurrentRace();
  raceState.lastRoster = roster;

  if (garagePreview) {
    scene.remove(garagePreview.root);
    garagePreview = null;
  }
  pitBay.visible = false;

  lobbyOverlay.classList.add('hidden');
  resultsOverlay.classList.add('hidden');
  raceHud.classList.remove('hidden');

  const localOwnerId = isOnlineRace ? network.myId : 'local';

  roster.forEach((entry, slotIdx) => {
    const isPlayer = entry.isHuman && entry.ownerPeerId === localOwnerId;
    const isBot = !entry.isHuman && (!isOnlineRace || network.isHost);

    const racer = new RacerEntity({
      id: entry.id,
      name: entry.name,
      isPlayer,
      isBot,
      color: entry.color,
      accentColor: entry.accentColor,
      hullId: entry.hullId,
      loadout: entry.loadout,
      track,
      scene,
    });
    racer.placeOnGrid(slotIdx);
    raceState.racers.push(racer);

    if (isPlayer) {
      raceState.player = racer;
    } else if (isBot) {
      raceState.bots.push(new BotController(racer, entry.skill || 0.94, (Math.random() - 0.5) * 0.5));
    }
  });

  if (raceState.player) {
    txtWeaponName.textContent = raceState.player.weaponSpec.short;
  }
  hudTotal.textContent = `/${raceState.racers.length}`;

  raceState.active = true;
  raceState.started = false;
  raceState.countdown = 3.2;
  raceState.elapsed = 0;
  raceState.lastCountBeep = 4;
  countdownBanner.classList.remove('hidden');
  updateCardSlotsUI();
}

btnStartSolo.addEventListener('click', () => {
  isOnlineRace = false;
  startRaceWithRoster(buildSoloRoster());
});

btnPlayAgain.addEventListener('click', () => {
  if (isOnlineRace && !network.isHost) {
    showFeed('⏳ Đang chờ chủ phòng bắt đầu lại...');
    return;
  }
  if (isOnlineRace && network.isHost) {
    network.hostStartRace(raceState.lastRoster);
  } else {
    startRaceWithRoster(raceState.lastRoster);
  }
});

function returnToGarage() {
  clearCurrentRace();
  podAudio.updateEngine({ active: false });
  raceHud.classList.add('hidden');
  targetLockEl?.classList.add('hidden');
  hitmarkerEl?.classList.add('hidden');
  resultsOverlay.classList.add('hidden');
  lobbyOverlay.classList.remove('hidden');
  rebuildGaragePreview(false);
}

btnExitRace.addEventListener('click', returnToGarage);
btnBackGarage.addEventListener('click', returnToGarage);

btnMute.addEventListener('click', () => {
  podAudio.setMuted(!podAudio.muted);
  btnMute.textContent = podAudio.muted ? '🔇' : '🔊';
});

// --- WEAPONS & REWARD CARDS ---
function executeWeaponEffects(actor, broadcast = true) {
  if (!actor || actor.respawnTimer > 0) return;
  const spec = actor.weaponSpec;
  actor.weaponCooldown = spec.cooldown;
  if (!actor.isRemote) {
    actor.ammo = Math.max(0, actor.ammo - 1);
  }

  const { dir } = actor.getAimTargetAndDir(raceState.racers);
  const fwd = actor.getForwardVec();
  const right = actor.getRightVec();

  if (spec.id === 'ion') {
    if (actor.isPlayer) podAudio.playIonShot();
    for (const side of [-1, 1]) {
      const spawnPos = actor.pos.clone().addScaledVector(fwd, 3.4).addScaledVector(right, side * 1.15);
      spawnPos.y += 0.35;
      projectiles.spawnIonBolt(actor, spawnPos, dir);
    }
  } else if (spec.id === 'mortar') {
    if (actor.isPlayer) podAudio.playMortarShot();
    const spawnPos = actor.pos.clone().addScaledVector(fwd, 3.6);
    spawnPos.y += 0.6;
    projectiles.spawnMortarOrb(actor, spawnPos, dir);
  } else if (spec.id === 'sidesaw') {
    if (actor.isPlayer) podAudio.playSideSaw();
    projectiles.spawnRingEffect(actor.pos, 0xff6b2b, 10.5);
    if (!actor.isRemote) {
      for (const other of raceState.racers) {
        if (other.id === actor.id || other.respawnTimer > 0) continue;
        if (other.pos.distanceTo(actor.pos) < 11.2) {
          if (other.isRemote && isOnlineRace) {
            network.sendEvent({
              kind: 'hit_racer',
              targetId: other.id,
              dmg: 36,
              source: `${actor.name} (Cưa Hông)`,
            });
          } else {
            const d = other.takeDamage(36, `${actor.name} (Cưa Hông)`, raceCallbacks);
            const push = other.pos.clone().sub(actor.pos).setY(0).normalize();
            other.vel.addScaledVector(push, 28);
            if (actor.isPlayer && d > 0) {
              podAudio.playHitConfirm();
              triggerHitmarker(`✕ -${Math.round(d)}`);
              showFeed(`🪚 Chém Cưa Hông trúng ${other.name}!`);
            }
          }
        }
      }
    }
  } else if (spec.id === 'emp') {
    if (actor.isPlayer) podAudio.playEmp();
    projectiles.spawnRingEffect(actor.pos, 0x3ef0ff, 17);
    if (!actor.isRemote) {
      for (const other of raceState.racers) {
        if (other.id === actor.id || other.respawnTimer > 0) continue;
        if (other.pos.distanceTo(actor.pos) < 17.5) {
          if (other.isRemote && isOnlineRace) {
            network.sendEvent({
              kind: 'hit_racer',
              targetId: other.id,
              dmg: 18,
              emp: 2.4,
              source: `${actor.name} (Xung EMP)`,
            });
          } else {
            other.takeDamage(18, `${actor.name} (Xung EMP)`, raceCallbacks);
            other.empTimer = 2.4;
            if (actor.isPlayer) {
              podAudio.playHitConfirm();
              triggerHitmarker('✕ EMP!');
              showFeed(`🌀 Xung EMP làm tê liệt ${other.name}!`);
            }
          }
        }
      }
    }
  }

  if (broadcast && isOnlineRace && !actor.isRemote) {
    network.sendEvent({ kind: 'fire_weapon', actorId: actor.id });
  }
}

function executeCardEffects(actor, cardId, explicitTargetId = null, broadcast = true) {
  if (!actor || actor.respawnTimer > 0) return;

  if (cardId === 'hyperboost') {
    actor.hyperBoostTimer = 3.2;
    actor.boostEnergy = Math.min(100, actor.boostEnergy + 35);
    if (actor.isPlayer) {
      podAudio.playBoost();
      showFeed('🚀 SIÊU TĂNG TỐC! Miễn nhiễm trơn trượt!');
    }
  } else if (cardId === 'shield') {
    actor.shieldTimer = 5.0;
    if (actor.isPlayer) {
      podAudio.playCardPickup();
      showFeed('🛡️ KHIÊN NĂNG LƯỢNG BẬT (5s)!');
    }
  } else if (cardId === 'repair') {
    actor.hp = Math.min(actor.maxHp, actor.hp + actor.maxHp * 0.45);
    actor.oilTimer = 0;
    actor.empTimer = 0;
    if (actor.isPlayer) {
      podAudio.playCardPickup();
      showFeed('🔧 SỬA CHỮA NANO (+45% Độ bền)!');
    }
  } else if (cardId === 'rocket') {
    let target = raceState.racers.find((r) => r.id === explicitTargetId) || null;
    if (!target) {
      const rivals = raceState.racers.filter((r) => r.id !== actor.id && r.respawnTimer <= 0);
      rivals.sort((a, b) => a.pos.distanceToSquared(actor.pos) - b.pos.distanceToSquared(actor.pos));
      const ahead = rivals.find((r) => r.totalProgress > actor.totalProgress);
      target = ahead || rivals[0] || null;
    }
    projectiles.spawnRocket(actor, target);
    if (actor.isPlayer) {
      podAudio.playIonShot();
      showFeed(target ? `🎯 Phóng Tên Lửa khóa ${target.name}!` : '🎯 Phóng Tên Lửa!');
    }
    explicitTargetId = target?.id || null;
  } else if (cardId === 'dropmine') {
    const fwd = actor.getForwardVec();
    const dropPos = actor.pos.clone().addScaledVector(fwd, -5.5);
    const proj = track.project(dropPos, actor.trackT);
    dropPos.y = proj.surfaceY;
    if (!actor.isRemote) {
      track.spawnDynamicTrap('oil', dropPos, proj.t);
      const minePos = dropPos.clone().addScaledVector(fwd, -4.5);
      track.spawnDynamicTrap('mine', minePos, proj.t);
      if (isOnlineRace) {
        network.sendEvent({ kind: 'spawn_trap', trapType: 'oil', x: dropPos.x, y: dropPos.y, z: dropPos.z, t: proj.t });
        network.sendEvent({ kind: 'spawn_trap', trapType: 'mine', x: minePos.x, y: minePos.y, z: minePos.z, t: proj.t });
      }
    }
    if (actor.isPlayer) showFeed('💣 Đã rải Vũng Dầu & Mìn phía sau!');
  } else if (cardId === 'siphon') {
    const rivals = raceState.racers
      .filter((r) => r.id !== actor.id && r.respawnTimer <= 0 && r.pos.distanceTo(actor.pos) < 85)
      .sort((a, b) => a.pos.distanceToSquared(actor.pos) - b.pos.distanceToSquared(actor.pos));
    const victim = rivals[0];
    if (victim) {
      actor.boostEnergy = Math.min(100, actor.boostEnergy + 50);
      actor.hyperBoostTimer = Math.max(actor.hyperBoostTimer, 1.5);
      if (!actor.isRemote) {
        if (victim.isRemote && isOnlineRace) {
          network.sendEvent({ kind: 'hit_racer', targetId: victim.id, dmg: 12, emp: 1.5, source: `${actor.name} (Hút EMP)` });
        } else {
          victim.vel.multiplyScalar(0.72);
          victim.takeDamage(12, `${actor.name} (Hút EMP)`, raceCallbacks);
        }
      }
      if (actor.isPlayer) {
        podAudio.playEmp();
        showFeed(`🧲 Hút tốc độ từ ${victim.name}!`);
      }
    } else if (actor.isPlayer) {
      actor.boostEnergy = Math.min(100, actor.boostEnergy + 35);
      showFeed('🧲 Không có xe gần — hồi +35% Nitro!');
    }
  }

  if (broadcast && isOnlineRace && !actor.isRemote) {
    network.sendEvent({ kind: 'use_card', actorId: actor.id, cardId, targetId: explicitTargetId });
  }
}

const raceActions = {
  fireWeapon(racer) {
    if (racer.weaponCooldown > 0 || !raceState.started) return;
    if (racer.ammo <= 0) {
      if (racer.isPlayer && (!racer._lastEmptyWarn || performance.now() - racer._lastEmptyWarn > 1800)) {
        racer._lastEmptyWarn = performance.now();
        showFeed('🔋 Hết đạn! Hãy chạy qua Trạm Tiếp Đạn xanh lá!');
      }
      return;
    }
    executeWeaponEffects(racer, true);
  },
  useCard(racer, slotIndex) {
    if (!raceState.started || slotIndex < 0 || slotIndex >= racer.cards.length) return;
    const cardId = racer.cards.splice(slotIndex, 1)[0];
    if (racer.isPlayer) updateCardSlotsUI();
    executeCardEffects(racer, cardId, null, true);
  },
};

function updateCardSlotsUI() {
  const p = raceState.player;
  for (let i = 0; i < 2; i++) {
    const el = cardSlotEls[i];
    const cardId = p?.cards[i];
    if (!cardId) {
      el.classList.add('empty');
      el.style.background = '';
      el.querySelector('.slot-body').innerHTML = 'TRỐNG';
    } else {
      const meta = getCardMeta(cardId);
      el.classList.remove('empty');
      el.style.background = `linear-gradient(160deg, #fffaf0 30%, ${meta.color}44 100%)`;
      el.querySelector('.slot-body').innerHTML = `<span class="slot-icon">${meta.icon}</span>${meta.name}`;
    }
  }
}

cardSlotEls.forEach((el, idx) => {
  el.addEventListener('click', () => {
    if (raceState.player) raceActions.useCard(raceState.player, idx);
  });
});

btnFireWeapon.addEventListener('click', () => {
  if (raceState.player) raceActions.fireWeapon(raceState.player);
});

// --- INPUTS (KEYBOARD + TOUCH) ---
const keys = new Set();
const touchState = { left: false, right: false, boost: false, brake: false, fire: false };

window.addEventListener('keydown', (e) => {
  if (document.activeElement?.tagName === 'INPUT') return;
  const code = e.code;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
    e.preventDefault();
  }
  keys.add(code);

  if (raceState.active && raceState.started && raceState.player) {
    if (code === 'Space' || code === 'KeyF') {
      raceActions.fireWeapon(raceState.player);
    } else if (code === 'Digit1' || code === 'KeyQ') {
      raceActions.useCard(raceState.player, 0);
    } else if (code === 'Digit2' || code === 'KeyE') {
      raceActions.useCard(raceState.player, 1);
    }
  }
});

window.addEventListener('keyup', (e) => keys.delete(e.code));

function bindTouchBtn(id, prop) {
  const el = document.getElementById(id);
  if (!el) return;
  const on = (ev) => { ev.preventDefault(); touchState[prop] = true; };
  const off = (ev) => { ev.preventDefault(); touchState[prop] = false; };
  el.addEventListener('touchstart', on, { passive: false });
  el.addEventListener('touchend', off, { passive: false });
  el.addEventListener('touchcancel', off, { passive: false });
}
bindTouchBtn('touch-left', 'left');
bindTouchBtn('touch-right', 'right');
bindTouchBtn('touch-boost', 'boost');
bindTouchBtn('touch-brake', 'brake');
bindTouchBtn('touch-fire', 'fire');
document.getElementById('touch-fire')?.addEventListener('touchstart', (e) => {
  e.preventDefault();
  if (raceState.player) raceActions.fireWeapon(raceState.player);
}, { passive: false });

function pollPlayerInput() {
  const p = raceState.player;
  if (!p) return;

  const isTouchMode = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  const up = keys.has('KeyW') || keys.has('ArrowUp') || (isTouchMode && !touchState.brake);
  const down = keys.has('KeyS') || keys.has('ArrowDown') || touchState.brake;
  const left = keys.has('KeyA') || keys.has('ArrowLeft') || touchState.left;
  const right = keys.has('KeyD') || keys.has('ArrowRight') || touchState.right;
  const boost = keys.has('ShiftLeft') || keys.has('ShiftRight') || touchState.boost;

  p.input = {
    throttle: up ? 1 : down ? -0.6 : 0,
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    boost,
    brake: down,
  };
}

// --- PICKUPS, GATES & TRAPS CHECK ---
function checkTrackInteractions(racer) {
  if (racer.respawnTimer > 0 || racer.isRemote) return;

  for (const pk of track.pickups) {
    if (pk.cooldown > 0) continue;
    if (pk.pos.distanceToSquared(racer.pos) < 5.2 * 5.2) {
      pk.cooldown = 7.5;
      const cid = pk.cardId || getRandomCardId();
      racer.addCard(cid);
      if (racer.isPlayer) {
        podAudio.playCardPickup();
        updateCardSlotsUI();
        const meta = getCardMeta(cid);
        showFeed(`🃏 Nhặt thẻ: ${meta.icon} ${meta.name}!`);
      }
    }
  }

  // 2. Ammo Reload Depots
  for (const ad of track.ammoDepots || []) {
    if (ad.cooldown > 0) continue;
    if (ad.pos.distanceToSquared(racer.pos) < ad.radius * ad.radius) {
      ad.cooldown = 4.0;
      racer.ammo = racer.maxAmmo;
      if (racer.isPlayer) {
        podAudio.playAmmoReload();
        showFeed(`🔋 ĐÃ TIẾP ĐẦY ĐẠN (${racer.ammo}/${racer.maxAmmo})!`);
      }
    }
  }

  for (const pad of track.boostPads) {
    if (pad.pos.distanceToSquared(racer.pos) < pad.radius * pad.radius) {
      if (!racer._lastPad || performance.now() - racer._lastPad > 1000) {
        racer._lastPad = performance.now();
        racer.boostEnergy = Math.min(100, racer.boostEnergy + 20);
        racer.hyperBoostTimer = Math.max(racer.hyperBoostTimer, 1.15);
        if (racer.isPlayer) {
          podAudio.playBoost();
          showFeed('⚡ TẤM TĂNG TỐC! +Nitro & Bứt tốc!');
        }
      }
    }
  }

  for (const gate of track.boostGates) {
    if (gate.pos.distanceToSquared(racer.pos) < gate.radius * gate.radius) {
      if (!racer._lastGate || performance.now() - racer._lastGate > 2000) {
        racer._lastGate = performance.now();
        racer.boostEnergy = Math.min(100, racer.boostEnergy + 30);
        racer.hp = Math.min(racer.maxHp, racer.hp + 12);
        racer.hyperBoostTimer = Math.max(racer.hyperBoostTimer, 0.9);
        if (racer.isPlayer) {
          podAudio.playBoost();
          showFeed('💠 CỔNG NĂNG LƯỢNG! +Nitro & +12% Độ bền!');
        }
      }
    }
  }

  for (const tr of track.traps) {
    if (tr.cooldown > 0) continue;

    if (tr.type === 'barrier') {
      const dx = racer.pos.x - tr.pos.x;
      const dz = racer.pos.z - tr.pos.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < tr.radius * tr.radius && Math.abs(racer.pos.y - tr.pos.y) < 4.5) {
        let nx = dx;
        let nz = dz;
        let dist = Math.sqrt(distSq);
        const s = track.sampleAt(tr.t);
        if (dist < 0.8) {
          nx = s.right.x;
          nz = s.right.z;
          dist = 1;
        } else {
          nx /= dist;
          nz /= dist;
        }
        // Push racer cleanly out of hard barrier & deflect sideways!
        const pushOut = tr.radius + 0.45 - dist;
        racer.pos.x += nx * pushOut;
        racer.pos.z += nz * pushOut;

        const vDot = racer.vel.x * nx + racer.vel.z * nz;
        if (vDot < 0) {
          racer.vel.x -= 1.65 * vDot * nx;
          racer.vel.z -= 1.65 * vDot * nz;
        }
        const sideSign = (dx * s.right.x + dz * s.right.z) >= 0 ? 1 : -1;
        racer.vel.addScaledVector(s.right, sideSign * 18);
        racer.vel.multiplyScalar(0.68);
        racer.roll += sideSign * 0.45;

        dust.burst(racer.pos, 10, 0xffd166);
        if (tr.cooldown <= 0) {
          tr.cooldown = 0.45;
          racer.takeDamage(18, 'Vật Cản Cứng', raceCallbacks);
          if (racer.isPlayer) {
            podAudio.playBarrierHit();
            raceCallbacks.onShake(0.85);
            showFeed('🧱 VA CHẠM VẬT CẢN CỨNG! Tàu bị hất văng sang bên!');
          }
        }
      }
    } else if (tr.type === 'mine') {
      if (tr.pos.distanceToSquared(racer.pos) < tr.radius * tr.radius) {
        tr.cooldown = 9.0;
        dust.burst(tr.pos, 18, 0xff5a26);
        projectiles.spawnRingEffect(tr.pos, 0xff3b30, 12);
        if (racer.shieldTimer <= 0) {
          racer.takeDamage(24, 'Bom Nổ', raceCallbacks);
          const s = track.sampleAt(racer.trackT);
          const blastSide = Math.random() < 0.5 ? -1 : 1;
          racer.vel.addScaledVector(s.right, blastSide * 24);
          racer.vel.multiplyScalar(0.65);
          racer.vy = 5.5;
          racer.spinOutDir = blastSide;
          racer.spinOutTimer = 1.45;
          racer.oilTimer = 1.8;
          if (racer.isPlayer) {
            podAudio.playTrapHit();
            raceCallbacks.onShake(1.0);
            showFeed('💣 TRÚNG BOM! Tàu bị trượt & mất lái một đoạn!');
          }
        }
      }
    } else if (tr.type === 'oil') {
      if (tr.pos.distanceToSquared(racer.pos) < (tr.radius + 1.5) * (tr.radius + 1.5)) {
        if (racer.shieldTimer <= 0 && racer.hyperBoostTimer <= 0) {
          if (racer.oilTimer <= 0.2 && racer.isPlayer) {
            podAudio.playTrapHit();
            showFeed('🛢️ VŨNG DẦU TRƠN! Coi chừng văng đuôi!');
          }
          racer.oilTimer = 2.0;
        }
      }
    } else if (tr.type === 'laser' && tr.active) {
      const diff = racer.pos.clone().sub(tr.pos);
      const along = Math.abs(diff.dot(tr.tangent));
      const signedLat = diff.dot(tr.right);
      const beamHalf = tr.beamHalfW ?? tr.halfWidth;
      const beamCenter = tr.currentLat ?? 0;
      if (along < 2.4 && Math.abs(signedLat - beamCenter) < beamHalf + 1.2 && racer.pos.y < tr.pos.y + 5.6) {
        tr.cooldown = 1.2;
        if (racer.shieldTimer <= 0) {
          racer.takeDamage(20, 'Tia Laser Quét', raceCallbacks);
          racer.empTimer = 1.4;
          racer.vel.multiplyScalar(0.68);
          if (racer.isPlayer) {
            podAudio.playTrapHit();
            showFeed('⚡ DÍNH TIA LASER! Giảm tốc & nhiễu động cơ!');
          }
        }
      }
    } else if (tr.type === 'geyser' && tr.erupting) {
      if (tr.pos.distanceToSquared(racer.pos) < tr.radius * tr.radius) {
        tr.cooldown = 1.8;
        racer.vy = 25;
        if (racer.isPlayer) {
          podAudio.playBoost();
          showFeed('🌪️ MẠCH PHUN NHIỆT! Tàu bị thổi bay lên không!');
        }
      }
    }
  }
}

// --- MINIMAP & HUD ---
let _minimapBounds = null;
function getMinimapBounds() {
  if (_minimapBounds) return _minimapBounds;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const s of track.samples) {
    if (s.pos.x < minX) minX = s.pos.x;
    if (s.pos.x > maxX) maxX = s.pos.x;
    if (s.pos.z < minZ) minZ = s.pos.z;
    if (s.pos.z > maxZ) maxZ = s.pos.z;
  }
  const spanX = Math.max(1, maxX - minX);
  const spanZ = Math.max(1, maxZ - minZ);
  const span = Math.max(spanX, spanZ);
  _minimapBounds = {
    cx: (minX + maxX) * 0.5,
    cz: (minZ + maxZ) * 0.5,
    span,
  };
  return _minimapBounds;
}

function drawMinimap() {
  const ctx = minimapCtx;
  const w = minimapCanvas.width;
  const h = minimapCanvas.height;
  ctx.clearRect(0, 0, w, h);

  const b = getMinimapBounds();
  const scale = (Math.min(w, h) - 24) / b.span;
  const mapX = (wx) => w * 0.5 + (wx - b.cx) * scale;
  const mapY = (wz) => h * 0.5 + (wz - b.cz) * scale;

  ctx.strokeStyle = '#1e1614';
  ctx.lineWidth = 7;
  ctx.beginPath();
  track.samples.forEach((s, idx) => {
    const px = mapX(s.pos.x);
    const py = mapY(s.pos.z);
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();

  ctx.strokeStyle = '#f2dfc1';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  for (const r of raceState.racers) {
    const px = mapX(r.pos.x);
    const py = mapY(r.pos.z);
    ctx.beginPath();
    ctx.arc(px, py, r.isPlayer ? 5.5 : 3.8, 0, Math.PI * 2);
    ctx.fillStyle = r.isPlayer ? '#e64b35' : `#${r.color.toString(16).padStart(6, '0')}`;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#1e1614';
    ctx.stroke();
  }
}

function updateHUD() {
  const p = raceState.player;
  if (!p) return;

  const sorted = [...raceState.racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  sorted.forEach((r, idx) => (r.rank = idx + 1));

  hudRank.textContent = p.rank;
  hudLap.textContent = Math.min(TRACK_CONFIG.totalLaps, p.lap);

  const mins = Math.floor(raceState.elapsed / 60);
  const secs = (raceState.elapsed % 60).toFixed(1).padStart(4, '0');
  hudTimer.textContent = `${String(mins).padStart(2, '0')}:${secs}`;
  hudBiome.textContent = p.biomeNameVi;

  const hpPct = Math.max(0, Math.round((p.hp / p.maxHp) * 100));
  barHp.style.width = `${hpPct}%`;
  barHp.style.background = hpPct > 45 ? '#34c759' : hpPct > 22 ? '#f59e0b' : '#ef4444';
  txtHp.textContent = `${Math.round(p.hp)}`;

  const boostPct = Math.round(p.boostEnergy);
  barBoost.style.width = `${boostPct}%`;
  txtBoost.textContent = `${boostPct}%`;

  if (p.ammo <= 0) {
    txtWeaponCd.textContent = '0/' + p.maxAmmo + ' 🔋';
    txtWeaponCd.style.color = '#b83321';
  } else if (p.weaponCooldown > 0.25) {
    txtWeaponCd.textContent = `${p.ammo}/${p.maxAmmo} (${p.weaponCooldown.toFixed(1)}s)`;
    txtWeaponCd.style.color = '#d97706';
  } else {
    txtWeaponCd.textContent = `${p.ammo}/${p.maxAmmo}`;
    txtWeaponCd.style.color = '#1c7c3c';
  }

  // Soft Lock-On Reticle projection over rival ahead
  const { target } = p.getAimTargetAndDir(raceState.racers);
  if (target && p.ammo > 0) {
    const projPos = target.pos.clone().add(new THREE.Vector3(0, 1.5, 0)).project(camera);
    if (projPos.z < 1) {
      const sx = (projPos.x * 0.5 + 0.5) * window.innerWidth;
      const sy = (-projPos.y * 0.5 + 0.5) * window.innerHeight;
      targetLockEl.style.left = `${sx}px`;
      targetLockEl.style.top = `${sy}px`;
      targetLockNameEl.textContent = target.name;
      targetLockEl.classList.remove('hidden');
    } else {
      targetLockEl.classList.add('hidden');
    }
  } else {
    targetLockEl.classList.add('hidden');
  }

  const alerts = [];
  if (p.shieldTimer > 0) alerts.push(`<span class="alert-pill cyan">🛡️ KHIÊN ${p.shieldTimer.toFixed(1)}s</span>`);
  if (p.hyperBoostTimer > 0) alerts.push(`<span class="alert-pill cyan">🚀 SIÊU TỐC</span>`);
  if (p.spinOutTimer > 0) alerts.push(`<span class="alert-pill danger">💥 MẤT LÁI DO BOM!</span>`);
  if (p.oilTimer > 0) alerts.push(`<span class="alert-pill danger">🛢️ DÍNH DẦU TRƠN!</span>`);
  if (p.empTimer > 0) alerts.push(`<span class="alert-pill danger">🌀 NHIỄU EMP!</span>`);
  if (p.driftAmount > 0.22) alerts.push(`<span class="alert-pill">💨 DRIFT +NITRO</span>`);
  if (p.shakeLevel > 0.48) alerts.push(`<span class="alert-pill danger">🪨 ĐỊA HÌNH RUNG MẠNH!</span>`);
  if (p.grip < 0.5 && p.oilTimer <= 0) alerts.push(`<span class="alert-pill">❄️ MẶT ĐƯỜNG TRƠN</span>`);
  surfaceAlerts.innerHTML = alerts.join('');

  hudSpeed.textContent = Math.round(p.speed * 3.8);
  hudGrip.textContent = `${Math.round(p.grip * 100)}%`;
  hudShake.textContent = `${Math.min(100, Math.round(p.shakeLevel * 120))}%`;

  drawMinimap();
}

function showResultsOverlay() {
  const sorted = [...raceState.racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });

  resultsList.innerHTML = '';
  sorted.forEach((r, i) => {
    const li = document.createElement('li');
    const timeStr = r.finished ? `${r.finishTime.toFixed(1)}s` : `Vòng ${r.lap}`;
    li.innerHTML = `<span>#${i + 1} ${r.name}${r.isPlayer ? ' (BẠN)' : ''}</span><span>${timeStr}</span>`;
    if (r.isPlayer) li.style.background = '#ffe08a';
    resultsList.appendChild(li);
  });
  resultsOverlay.classList.remove('hidden');
}

// --- MAIN LOOP ---
const clock = new THREE.Clock();
const camTargetPos = new THREE.Vector3();
const camLookTarget = new THREE.Vector3();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  const elapsed = clock.elapsedTime;

  track.update(dt, elapsed);
  dust.update(dt);

  if (!raceState.active) {
    // Interactive 3D Hangar Pit-Bay camera!
    const s0 = track.sampleAt(0.015);
    skyEnv.updateSkyForBiome(s0.biome, dt, hangarStagePos);

    if (garageCam.autoSpin && !garageCam.dragging) {
      garageCam.targetAzimuth += dt * 0.24;
    }
    garageCam.azimuth += (garageCam.targetAzimuth - garageCam.azimuth) * Math.min(1, dt * 6.5);
    garageCam.elevation += (garageCam.targetElevation - garageCam.elevation) * Math.min(1, dt * 6.5);
    garageCam.distance += (garageCam.targetDistance - garageCam.distance) * Math.min(1, dt * 6.5);
    garageCam.lookOffset.lerp(garageCam.targetLookOffset, Math.min(1, dt * 6.5));

    if (garagePreview) {
      if (garageCam.snapPulse > 0) {
        garageCam.snapPulse = Math.max(0, garageCam.snapPulse - dt * 1.4);
        const s = 1 + Math.sin((garageCam.snapPulse / 0.28) * Math.PI) * 0.08;
        garagePreview.root.scale.setScalar(s);
      } else {
        garagePreview.root.scale.setScalar(1);
      }

      garagePreview.root.position.y = hangarStagePos.y + 2.3 + Math.sin(elapsed * 2.6) * 0.14;
      garagePreview.updateVisuals(dt, elapsed, {
        speedRatio: 0.52,
        boostActive: false,
        steer: 0,
        shieldActive: false,
        hitFlash: 0,
        roughness: 0.04,
      });

      const horiz = Math.cos(garageCam.elevation) * garageCam.distance;
      const vert = Math.sin(garageCam.elevation) * garageCam.distance;
      camera.fov += (54 - camera.fov) * Math.min(1, dt * 6);
      camera.updateProjectionMatrix();

      camera.position.set(
        hangarStagePos.x + Math.sin(garageCam.azimuth) * horiz,
        hangarStagePos.y + 2.1 + vert,
        hangarStagePos.z + Math.cos(garageCam.azimuth) * horiz
      );
      camera.lookAt(
        hangarStagePos.x + garageCam.lookOffset.x,
        hangarStagePos.y + garageCam.lookOffset.y,
        hangarStagePos.z + garageCam.lookOffset.z
      );
    }
    renderer.render(scene, camera);
    return;
  }

  // Countdown phase
  if (!raceState.started) {
    raceState.countdown -= dt;
    const ceil = Math.ceil(raceState.countdown);
    if (ceil >= 1 && ceil <= 3) {
      countdownBanner.textContent = String(ceil);
      if (ceil < raceState.lastCountBeep) {
        raceState.lastCountBeep = ceil;
        podAudio.playCountdown(false);
      }
    } else if (raceState.countdown <= 0) {
      raceState.started = true;
      countdownBanner.textContent = 'PHÓNG!';
      podAudio.playCountdown(true);
      setTimeout(() => countdownBanner.classList.add('hidden'), 750);
    }
  } else {
    raceState.elapsed += dt;
  }

  if (raceState.started) {
    pollPlayerInput();
    // Hold Space/F/Fire for automatic rapid fire (especially Pháo Liên Thanh Ion!)
    if (
      raceState.player &&
      raceState.player.weaponSpec.fireMode === 'auto' &&
      (keys.has('Space') || keys.has('KeyF') || touchState.fire)
    ) {
      raceActions.fireWeapon(raceState.player);
    }
    for (const bot of raceState.bots) {
      bot.update(dt, track, raceState.racers, raceState.player, raceActions);
    }
  }

  for (const r of raceState.racers) {
    if (r.isRemote) {
      if (r._latestNetSnap) {
        r.applyRemoteSnapshot(r._latestNetSnap, dt);
      }
    } else {
      r.updatePhysics(dt, elapsed, raceState.started, raceCallbacks);
      if (raceState.started) checkTrackInteractions(r);
    }
  }

  if (raceState.started) {
    resolveRacerCollisions(raceState.racers, dust, raceCallbacks);
    projectiles.update(dt, raceState.racers, dust, raceCallbacks);
  }

  if (isOnlineRace && raceState.player) {
    raceState.netSendAccum += dt;
    if (raceState.netSendAccum >= 0.05) {
      raceState.netSendAccum = 0;
      const p = raceState.player;
      network.sendState({
        id: p.id,
        x: +p.pos.x.toFixed(2),
        y: +p.pos.y.toFixed(2),
        z: +p.pos.z.toFixed(2),
        yaw: +p.yaw.toFixed(3),
        roll: +p.roll.toFixed(3),
        steer: +p.input.steer.toFixed(2),
        hp: Math.round(p.hp),
        lap: p.lap,
        t: +p.trackT.toFixed(4),
        prog: +p.totalProgress.toFixed(4),
        spd: Math.round(p.speed),
        fin: p.finished ? 1 : 0,
        ft: +p.finishTime.toFixed(2),
        sh: p.shieldTimer > 0 ? 1 : 0,
        hb: p.hyperBoostTimer > 0 ? 1 : 0,
      });

      if (network.isHost) {
        for (const botCtrl of raceState.bots) {
          const b = botCtrl.racer;
          network.sendState({
            id: b.id,
            x: +b.pos.x.toFixed(2),
            y: +b.pos.y.toFixed(2),
            z: +b.pos.z.toFixed(2),
            yaw: +b.yaw.toFixed(3),
            roll: +b.roll.toFixed(3),
            steer: +b.input.steer.toFixed(2),
            hp: Math.round(b.hp),
            lap: b.lap,
            t: +b.trackT.toFixed(4),
            prog: +b.totalProgress.toFixed(4),
            spd: Math.round(b.speed),
            fin: b.finished ? 1 : 0,
            ft: +b.finishTime.toFixed(2),
            sh: b.shieldTimer > 0 ? 1 : 0,
            hb: b.hyperBoostTimer > 0 ? 1 : 0,
          });
        }
      }
    }
  }

  // Chase Camera + Terrain Shake + Speed FOV
  const p = raceState.player;
  if (p) {
    const proj = track.project(p.pos, p.trackT);
    skyEnv.updateSkyForBiome(proj.biome, dt, p.pos);

    const fwd = p.getForwardVec();
    const speedRatio = Math.min(1.4, p.speed / 95);
    const desiredFov = 62 + speedRatio * 14 + (p.hyperBoostTimer > 0 ? 10 : 0);
    camera.fov += (desiredFov - camera.fov) * Math.min(1, dt * 6);
    camera.updateProjectionMatrix();

    camTargetPos.copy(p.pos).addScaledVector(fwd, -11.8);
    camTargetPos.y += 4.6;
    camera.position.lerp(camTargetPos, Math.min(1, dt * 11));

    raceState.camShake = Math.max(0, raceState.camShake - dt * 2.4);
    const totalShake = p.shakeLevel * 0.45 + raceState.camShake * 0.65;
    if (totalShake > 0.01) {
      camera.position.x += (Math.random() - 0.5) * totalShake;
      camera.position.y += (Math.random() - 0.5) * totalShake * 0.9;
    }

    camLookTarget.copy(p.pos).addScaledVector(fwd, 14);
    camLookTarget.y += 1.4;
    camera.lookAt(camLookTarget);

    podAudio.updateEngine({
      active: raceState.started && p.respawnTimer <= 0,
      speedRatio,
      boostActive: p.hyperBoostTimer > 0 || (p.input.boost && p.boostEnergy > 4),
      roughness: p.roughness,
      driftAmount: p.driftAmount,
    });

    updateHUD();
    speedLinesEl.style.opacity = String(
      Math.max(0, Math.min(0.85, (p.speed * 3.8 - 330) / 160)) + (p.hyperBoostTimer > 0 ? 0.35 : 0)
    );
  }

  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

initGarageUI();
rebuildGaragePreview(false);
animate();
