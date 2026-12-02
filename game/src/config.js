// Tuning tables for EMBER COAST GP: view size, race format, the three player
// cars and the seven rival drivers. Everything the simulation and the
// renderer need as numbers lives here so the other files stay about logic.

export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 720;
export const STEP = 1 / 60;
export const RACE_LAPS = 3;
export const FIELD_SIZE = 8;

/** World units shown across the screen at base zoom; the camera eases out at speed. */
export const CAMERA_BASE_WIDTH = 980;
export const ROAD_HALF_WIDTH = 60;
export const BARRIER_MARGIN = 40;

/** Player cars: same physics, different trade-offs the menu stat bars show. */
export const PLAYER_CARS = [
  {
    id: 'kestrel',
    name: 'KESTREL GT',
    kind: 'gt',
    blurb: 'Balanced grand tourer. Forgiving everywhere, master of nowhere.',
    topSpeed: 332,
    accel: 158,
    brake: 300,
    grip: 7.4,
    steerRate: 2.55,
    body: '#e63b2e',
    trim: '#ffd23f',
    dark: '#8f1d14',
    stats: { speed: 7, accel: 7, grip: 7 },
  },
  {
    id: 'viper',
    name: 'VIPER F',
    kind: 'formula',
    blurb: 'Open-wheel rocket. Fastest in a straight line, nervous in the wet line.',
    topSpeed: 358,
    accel: 146,
    brake: 330,
    grip: 6.1,
    steerRate: 2.85,
    body: '#2e7de6',
    trim: '#eaf6ff',
    dark: '#173f73',
    stats: { speed: 10, accel: 6, grip: 5 },
  },
  {
    id: 'badger',
    name: 'BADGER R',
    kind: 'rally',
    blurb: 'Rally hatch with claws. Launches hard and drifts like it means it.',
    topSpeed: 316,
    accel: 176,
    brake: 285,
    grip: 8.6,
    steerRate: 2.7,
    body: '#37b24d',
    trim: '#fff3bf',
    dark: '#1d5c2a',
    stats: { speed: 6, accel: 9, grip: 10 },
  },
];

/** Rival drivers: name, colours, silhouette and base pace (1 = player-car pace). */
export const RIVALS = [
  { name: 'VEX', kind: 'formula', body: '#7b2ff7', trim: '#f3e8ff', dark: '#3d1478', skill: 0.995, aggression: 0.8 },
  { name: 'MIRA', kind: 'gt', body: '#f76707', trim: '#fff4e6', dark: '#7a3403', skill: 0.985, aggression: 0.55 },
  { name: 'KODA', kind: 'rally', body: '#e64980', trim: '#fff0f6', dark: '#701c3d', skill: 0.978, aggression: 0.65 },
  { name: 'JUNO', kind: 'gt', body: '#15aabf', trim: '#e3fafc', dark: '#0b4a54', skill: 0.97, aggression: 0.45 },
  { name: 'RHEA', kind: 'formula', body: '#fab005', trim: '#fff9db', dark: '#7a5603', skill: 0.962, aggression: 0.7 },
  { name: 'TAJ', kind: 'rally', body: '#4dabf7', trim: '#e7f5ff', dark: '#1c4a73', skill: 0.955, aggression: 0.5 },
  { name: 'SOL', kind: 'gt', body: '#e9ecef', trim: '#343a40', dark: '#868e96', skill: 0.948, aggression: 0.4 },
];

export const BEST_KEY = 'ember-coast-gp-best-v1';

/** Display speed: world units per second read as km/h on the HUD. */
export function speedToKmh(unitsPerSecond) {
  return Math.round(Math.abs(unitsPerSecond) * 0.62);
}

/** Seconds as m:ss.mmm for lap and race clocks. */
export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '--:--.---';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  const whole = Math.floor(rest);
  const millis = Math.floor((rest - whole) * 1000);
  return `${minutes}:${String(whole).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

/** Gap seconds as +s.mmm. */
export function formatGap(seconds) {
  if (!Number.isFinite(seconds)) return '--';
  return `+${seconds.toFixed(3)}`;
}
