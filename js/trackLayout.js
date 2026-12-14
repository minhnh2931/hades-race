// Shared track spline points & buff/ammo/trap layout (editable via editor.html!)

export const LAYOUT_STORAGE_KEY = 'hades_race_track_layout_v1';

export const TRACK_SPLINE_COORDS = [
  [0, 0, 0],
  [0, 0, -280],
  [110, 6, -580],
  [380, 14, -760],
  [720, 22, -680],
  [980, 32, -420],
  [820, 42, -120],
  [1060, 48, 180],
  [1140, 38, 520],
  [920, 16, 820],
  [560, -6, 980],
  [160, -8, 860],
  [-180, -8, 1020],
  [-580, -8, 920],
  [-860, -4, 640],
  [-920, 8, 280],
  [-680, 16, -20],
  [-880, 22, -340],
  [-660, 14, -620],
  [-360, 6, -460],
  [-320, 2, -120],
  [-240, 0, 180],
  [-80, 0, 280],
  [0, 0, 180],
];

// Curated default layout across the 7,000m 6-biome loop:
// Every trap leaves clean racing lines; ammo depots sit at strategic intervals; no blind traps at t=0!
export const DEFAULT_TRACK_LAYOUT = {
  pickups: [
    // Colossus Canyon (0.00 - 0.17)
    { t: 0.045, lat: -0.45, cardId: 'random' },
    { t: 0.045, lat: 0.0, cardId: 'random' },
    { t: 0.045, lat: 0.45, cardId: 'random' },
    { t: 0.125, lat: -0.45, cardId: 'random' },
    { t: 0.125, lat: 0.0, cardId: 'random' },
    { t: 0.125, lat: 0.45, cardId: 'random' },
    // Boulder Rapids (0.17 - 0.34)
    { t: 0.22, lat: -0.45, cardId: 'random' },
    { t: 0.22, lat: 0.0, cardId: 'random' },
    { t: 0.22, lat: 0.45, cardId: 'random' },
    { t: 0.30, lat: -0.45, cardId: 'random' },
    { t: 0.30, lat: 0.45, cardId: 'random' },
    // Sky Bridge (0.34 - 0.50)
    { t: 0.39, lat: -0.45, cardId: 'random' },
    { t: 0.39, lat: 0.0, cardId: 'random' },
    { t: 0.39, lat: 0.45, cardId: 'random' },
    { t: 0.47, lat: -0.4, cardId: 'random' },
    { t: 0.47, lat: 0.4, cardId: 'random' },
    // Salt Lake (0.50 - 0.68)
    { t: 0.56, lat: -0.45, cardId: 'random' },
    { t: 0.56, lat: 0.0, cardId: 'random' },
    { t: 0.56, lat: 0.45, cardId: 'random' },
    { t: 0.64, lat: -0.45, cardId: 'random' },
    { t: 0.64, lat: 0.45, cardId: 'random' },
    // Hades Gorge (0.68 - 0.84)
    { t: 0.73, lat: -0.42, cardId: 'random' },
    { t: 0.73, lat: 0.0, cardId: 'random' },
    { t: 0.73, lat: 0.42, cardId: 'random' },
    { t: 0.81, lat: -0.4, cardId: 'random' },
    { t: 0.81, lat: 0.4, cardId: 'random' },
    // Aqueduct Ruins (0.84 - 1.00)
    { t: 0.89, lat: -0.45, cardId: 'random' },
    { t: 0.89, lat: 0.0, cardId: 'random' },
    { t: 0.89, lat: 0.45, cardId: 'random' },
  ],

  ammoDepots: [
    { t: 0.09, lat: 0.0 },
    { t: 0.26, lat: -0.25 },
    { t: 0.43, lat: 0.22 },
    { t: 0.59, lat: 0.0 },
    { t: 0.76, lat: -0.2 },
    { t: 0.92, lat: 0.0 },
  ],

  boostPads: [
    { t: 0.055, lat: 0.0 },
    { t: 0.11, lat: -0.32 },
    { t: 0.21, lat: 0.32 },
    { t: 0.31, lat: 0.0 },
    { t: 0.38, lat: -0.35 },
    { t: 0.44, lat: 0.0 },
    { t: 0.54, lat: 0.32 },
    { t: 0.61, lat: -0.32 },
    { t: 0.72, lat: 0.0 },
    { t: 0.80, lat: 0.32 },
    { t: 0.88, lat: -0.32 },
    { t: 0.95, lat: 0.0 },
  ],

  boostGates: [
    { t: 0.14, lat: 0.0 },
    { t: 0.29, lat: -0.28 },
    { t: 0.45, lat: 0.0 },
    { t: 0.63, lat: 0.25 },
    { t: 0.79, lat: 0.0 },
    { t: 0.94, lat: 0.0 },
  ],

  traps: [
    // Solid Hard Barriers (deflect racers laterally on crash; clear sightlines!)
    { type: 'barrier', t: 0.075, lat: -0.38 },
    { type: 'barrier', t: 0.075, lat: 0.38 },
    { type: 'barrier', t: 0.16, lat: 0.0 },
    { type: 'barrier', t: 0.36, lat: -0.35 },
    { type: 'barrier', t: 0.48, lat: 0.34 },
    { type: 'barrier', t: 0.69, lat: -0.32 },
    { type: 'barrier', t: 0.85, lat: 0.3 },
    { type: 'barrier', t: 0.91, lat: -0.3 },

    // Mines (explode & cause severe skid/spin-out!)
    { type: 'mine', t: 0.105, lat: 0.28 },
    { type: 'mine', t: 0.20, lat: -0.25 },
    { type: 'mine', t: 0.28, lat: 0.32 },
    { type: 'mine', t: 0.41, lat: -0.24 },
    { type: 'mine', t: 0.57, lat: -0.32 },
    { type: 'mine', t: 0.65, lat: 0.28 },
    { type: 'mine', t: 0.74, lat: 0.30 },
    { type: 'mine', t: 0.87, lat: 0.0 },

    // Oil Slicks (guard inside lines & alternate lanes)
    { type: 'oil', t: 0.135, lat: 0.32 },
    { type: 'oil', t: 0.24, lat: 0.22 },
    { type: 'oil', t: 0.53, lat: -0.30 },
    { type: 'oil', t: 0.62, lat: 0.34 },
    { type: 'oil', t: 0.83, lat: -0.28 },
    { type: 'oil', t: 0.93, lat: 0.30 },

    // Sliding Laser Barriers (always 60% open to dodge!)
    { type: 'laser', t: 0.42, lat: 0.0 },
    { type: 'laser', t: 0.77, lat: 0.0 },
    { type: 'laser', t: 0.90, lat: 0.0 },

    // Thermal Geysers (Boulder Rapids & Hades Gorge)
    { type: 'geyser', t: 0.19, lat: 0.18 },
    { type: 'geyser', t: 0.27, lat: -0.22 },
    { type: 'geyser', t: 0.33, lat: 0.14 },
    { type: 'geyser', t: 0.71, lat: -0.22 },
    { type: 'geyser', t: 0.75, lat: 0.24 },
    { type: 'geyser', t: 0.80, lat: -0.15 },
  ],
};

export function cloneDefaultLayout() {
  return JSON.parse(JSON.stringify(DEFAULT_TRACK_LAYOUT));
}

export function loadTrackLayout() {
  try {
    const raw = localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (!raw) return cloneDefaultLayout();
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.pickups) || !Array.isArray(parsed.traps)) {
      return cloneDefaultLayout();
    }
    return {
      pickups: parsed.pickups || [],
      ammoDepots: parsed.ammoDepots || [],
      boostPads: parsed.boostPads || [],
      boostGates: parsed.boostGates || [],
      traps: parsed.traps || [],
    };
  } catch (_) {
    return cloneDefaultLayout();
  }
}

export function saveTrackLayout(layout) {
  localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(layout));
}

export function resetTrackLayout() {
  localStorage.removeItem(LAYOUT_STORAGE_KEY);
  return cloneDefaultLayout();
}
