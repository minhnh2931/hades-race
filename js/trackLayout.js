// Shared track obstacle & ammo depot layout (cards, bombs, boost pads/gates removed per design!)

export const LAYOUT_STORAGE_KEY = 'hades_race_track_layout_v2';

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

// Clean terrain-only racing with hard barriers/rocks to weave through + ammo reload stations
export const DEFAULT_TRACK_LAYOUT = {
  ammoDepots: [
    { t: 0.08, lat: 0.0 },
    { t: 0.24, lat: -0.22 },
    { t: 0.41, lat: 0.20 },
    { t: 0.58, lat: 0.0 },
    { t: 0.75, lat: -0.18 },
    { t: 0.91, lat: 0.0 },
  ],

  traps: [
    // Hard rock/steel obstacles well-spaced across the 2x wide track (always huge lanes to dodge!)
    { type: 'barrier', t: 0.065, lat: -0.34 },
    { type: 'barrier', t: 0.065, lat: 0.34 },
    { type: 'barrier', t: 0.13, lat: 0.0 },
    { type: 'barrier', t: 0.19, lat: -0.30 },
    { type: 'barrier', t: 0.27, lat: 0.28 },
    { type: 'barrier', t: 0.36, lat: -0.28 },
    { type: 'barrier', t: 0.45, lat: 0.28 },
    { type: 'barrier', t: 0.54, lat: -0.25 },
    { type: 'barrier', t: 0.63, lat: 0.28 },
    { type: 'barrier', t: 0.71, lat: -0.30 },
    { type: 'barrier', t: 0.79, lat: 0.26 },
    { type: 'barrier', t: 0.86, lat: -0.25 },
    { type: 'barrier', t: 0.94, lat: 0.25 },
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
    if (!parsed || !Array.isArray(parsed.traps)) {
      return cloneDefaultLayout();
    }
    return {
      ammoDepots: parsed.ammoDepots || [],
      traps: (parsed.traps || []).filter((tr) => tr.type === 'barrier'),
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
