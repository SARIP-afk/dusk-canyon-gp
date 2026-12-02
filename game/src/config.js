// Dusk Canyon GP — every tuning number and colour in one place.
// The world is a fixed 6500x4250 desert canyon; the renderer scales a
// 1280x720 camera view of it to the window, so no rule below depends
// on the screen size.
export const STEP = 1 / 60;
export const TOTAL_LAPS = 3;
export const RACERS = 8;

export const TRACK = {
  width: 132, // asphalt width in world units
  // World: 6500 x 4250 units; a lap at race pace takes ~35 s.
  points: [
    [1050, 3550], [2250, 3650], [3550, 3525], [4700, 3600],
    [5550, 3200], [5850, 2450], [5650, 1650], [4950, 1175],
    [4050, 1300], [3550, 1900], [2950, 1550], [2200, 1075],
    [1300, 1175], [750, 1800], [825, 2700],
  ],
  samples: 900,
  checkpoints: 8,
};

export const CAR = {
  length: 44,
  width: 22,
  maxSpeed: 640, // px/s on asphalt (~285 km/h on the HUD)
  accel: 420,
  brake: 760,
  reverseMax: 180,
  turnRate: 2.55, // rad/s at full lock and full speed
  grip: 8.5, // how fast lateral slide decays (lower = driftier)
  offTrackMax: 230,
  offTrackDrag: 1.6,
};

// Colour per grid slot. Slot 0 is the player (sunset orange).
export const RACER_COLORS = [
  '#ff7a1a', '#22c1ff', '#ffd23e', '#ff4d6d',
  '#7CFC66', '#c77dff', '#f8f9fa', '#ff9f1c',
];
export const RACER_NAMES = [
  'YOU', 'NOVA', 'KAI', 'MIRA', 'DUNE', 'ORIN', 'VESK', 'LUMO',
];
// AI skill: target-speed multiplier and steering wobble per slot.
export const RACER_SKILL = [1.0, 0.985, 0.965, 0.95, 0.935, 0.92, 0.9, 0.88];

export const PALETTE = {
  sand: '#e8a35c',
  sandDark: '#d18a45',
  rock: '#8a4b2d',
  rockDark: '#6e3a22',
  asphalt: '#3a3f4a',
  asphaltEdge: '#f4f1e6',
  curbA: '#ff5a3c',
  curbB: '#f4f1e6',
  grass: '#c98a4b', // dry desert scrub, not lawn
  sky: '#2b1a3d',
  sun: '#ff9e45',
  panel: 'rgba(16, 10, 26, 0.78)',
  panelBorder: 'rgba(255, 158, 69, 0.55)',
  text: '#fff3e0',
  muted: '#d8b48f',
  accent: '#ff9e45',
  green: '#7CFC66',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const BEST_KEY = 'dusk-canyon-gp.best';
