// Screens and HUD: the title menu with car and circuit cards, the race
// instruments (position, lap, clocks, speedometer, nitro, position tower,
// minimap frame), countdown lights, pause and the results table. Everything
// sits in the corners so the road stays clear, with numbers big enough to
// read at contact-sheet size.

import { PLAYER_CARS, RACE_LAPS, formatGap, formatTime, speedToKmh } from './config.js';
import { TRACK_DEFS } from './track.js';
import { playerGaps } from './race.js';

const ACCENT = '#ffd23f';
const PANEL = 'rgba(10,14,20,0.74)';
const PANEL_EDGE = 'rgba(255,255,255,0.2)';

function panel(ctx, x, y, w, h, radius = 12) {
  ctx.save();
  ctx.fillStyle = PANEL;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

function text(ctx, value, x, y, size, color = '#f8f9fa', align = 'left', weight = 800) {
  ctx.save();
  ctx.font = `${weight} ${size}px Arial, Helvetica, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
  ctx.restore();
}

function button(ctx, rect, label, hot) {
  ctx.save();
  ctx.fillStyle = hot ? ACCENT : 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 10);
  ctx.fill();
  ctx.strokeStyle = hot ? '#fff3bf' : PANEL_EDGE;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.font = '900 20px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = hot ? '#14181f' : '#f8f9fa';
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
  ctx.restore();
}

/** Clickable rectangles on the title screen. */
export function titleButtons() {
  return {
    cars: [0, 1, 2].map((i) => ({ id: `car${i}`, x: 56, y: 238 + i * 118, w: 528, h: 106 })),
    tracks: [0, 1].map((i) => ({ id: `track${i}`, x: 656, y: 238 + i * 178, w: 568, h: 166 })),
    start: { id: 'start', x: 490, y: 622, w: 300, h: 58 },
  };
}

/** Clickable rectangles on the pause screen. */
export function pauseButtons() {
  return [
    { id: 'resume', x: 490, y: 330, w: 300, h: 54, label: 'RESUME' },
    { id: 'restart', x: 490, y: 396, w: 300, h: 54, label: 'RESTART RACE' },
    { id: 'menu', x: 490, y: 462, w: 300, h: 54, label: 'MAIN MENU' },
  ];
}

/** Clickable rectangles on the results screen. */
export function resultsButtons() {
  return [
    { id: 'again', x: 340, y: 612, w: 280, h: 54, label: 'RACE AGAIN' },
    { id: 'menu', x: 660, y: 612, w: 280, h: 54, label: 'CHANGE CAR' },
  ];
}

function drawCarPreview(ctx, def, cx, cy, scale) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(3, 5, 21, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#14161a';
  const wheels = def.kind === 'formula'
    ? [[13, -13], [13, 13], [-14, -13], [-14, 13]]
    : [[12, -10.5], [12, 10.5], [-12, -10.5], [-12, 10.5]];
  for (const [wx, wy] of wheels) ctx.fillRect(wx - 6, wy - 4.5, 12, 9);
  const grad = ctx.createLinearGradient(0, -11, 0, 11);
  grad.addColorStop(0, def.body);
  grad.addColorStop(1, def.dark);
  ctx.fillStyle = grad;
  if (def.kind === 'formula') {
    ctx.beginPath();
    ctx.moveTo(24, 0); ctx.lineTo(10, -4); ctx.lineTo(-16, -7); ctx.lineTo(-16, 7); ctx.lineTo(10, 4);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = def.dark;
    ctx.fillRect(-19, -11, 5, 22);
    ctx.fillStyle = def.body;
    ctx.fillRect(19, -9, 4, 18);
  } else if (def.kind === 'rally') {
    ctx.beginPath(); ctx.roundRect(-19, -11, 38, 22, 5); ctx.fill();
    ctx.fillStyle = def.trim;
    ctx.save();
    ctx.beginPath(); ctx.roundRect(-19, -11, 38, 22, 5); ctx.clip();
    ctx.rotate(0.5); ctx.fillRect(-26, -4, 52, 8);
    ctx.restore();
  } else {
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.quadraticCurveTo(19, -8, 10, -10);
    ctx.lineTo(-14, -10);
    ctx.quadraticCurveTo(-19, -8, -19, 0);
    ctx.quadraticCurveTo(-19, 8, -14, 10);
    ctx.lineTo(10, 10);
    ctx.quadraticCurveTo(19, 8, 20, 0);
    ctx.fill();
    ctx.fillStyle = def.trim;
    ctx.fillRect(-16, -2.5, 32, 5);
    ctx.fillStyle = def.dark;
    ctx.fillRect(-20, -12, 4, 24);
  }
  ctx.fillStyle = '#16202b';
  ctx.beginPath(); ctx.ellipse(0, 0, 8, 5.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function statBar(ctx, x, y, label, value) {
  text(ctx, label, x, y, 11, '#ced4da', 'left', 700);
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.roundRect(x + 34, y - 5, 110, 10, 5); ctx.fill();
  ctx.fillStyle = ACCENT;
  ctx.beginPath(); ctx.roundRect(x + 34, y - 5, value * 11, 10, 5); ctx.fill();
  ctx.restore();
}

/** Title menu over the live attract-mode circuit. */
export function drawTitle(ctx, renderer, builtTracks, ui) {
  ctx.save();
  const shade = ctx.createLinearGradient(0, 0, 0, 720);
  shade.addColorStop(0, 'rgba(8,12,18,0.82)');
  shade.addColorStop(0.35, 'rgba(8,12,18,0.45)');
  shade.addColorStop(1, 'rgba(8,12,18,0.78)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 1280, 720);
  ctx.restore();

  text(ctx, 'EMBER COAST GP', 640, 66, 62, '#ffffff', 'center', 900);
  text(ctx, 'TOP-DOWN GRAND PRIX · 3 LAPS · 8 CARS · BRAKE EARLY, WIN LATE', 640, 112, 17, ACCENT, 'center', 800);
  text(ctx, '← → choose car    ↑ ↓ choose circuit    ENTER or click START RACE', 640, 142, 14, '#e9ecef', 'center', 600);

  const buttons = titleButtons();
  panel(ctx, 40, 176, 560, 424);
  text(ctx, 'CHOOSE YOUR CAR', 60, 202, 19, ACCENT, 'left', 900);
  buttons.cars.forEach((rect, i) => {
    const def = PLAYER_CARS[i];
    const selected = ui.carIndex === i;
    ctx.save();
    ctx.fillStyle = selected ? 'rgba(255,210,63,0.16)' : 'rgba(255,255,255,0.05)';
    ctx.beginPath(); ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 10); ctx.fill();
    ctx.strokeStyle = selected ? ACCENT : 'rgba(255,255,255,0.14)';
    ctx.lineWidth = selected ? 3 : 1.5;
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.fillStyle = 'rgba(52,58,64,0.85)';
    ctx.beginPath(); ctx.roundRect(rect.x + 12, rect.y + 16, 104, 74, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.stroke();
    ctx.restore();
    drawCarPreview(ctx, def, rect.x + 64, rect.y + 53, 1.8);
    text(ctx, def.name, rect.x + 132, rect.y + 26, 21, '#ffffff', 'left', 900);
    text(ctx, def.blurb, rect.x + 132, rect.y + 50, 12.5, '#ced4da', 'left', 600);
    statBar(ctx, rect.x + 132, rect.y + 74, 'SPD', def.stats.speed);
    statBar(ctx, rect.x + 292, rect.y + 74, 'ACC', def.stats.accel);
    statBar(ctx, rect.x + 132, rect.y + 94, 'GRP', def.stats.grip);
    if (selected) text(ctx, 'SELECTED', rect.x + rect.w - 14, rect.y + 24, 12, ACCENT, 'right', 900);
  });

  panel(ctx, 640, 176, 600, 424);
  text(ctx, 'CHOOSE CIRCUIT', 660, 202, 19, ACCENT, 'left', 900);
  buttons.tracks.forEach((rect, i) => {
    const def = TRACK_DEFS[i];
    const selected = ui.trackIndex === i;
    ctx.save();
    ctx.fillStyle = selected ? 'rgba(255,210,63,0.16)' : 'rgba(255,255,255,0.05)';
    ctx.beginPath(); ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 10); ctx.fill();
    ctx.strokeStyle = selected ? ACCENT : 'rgba(255,255,255,0.14)';
    ctx.lineWidth = selected ? 3 : 1.5;
    ctx.stroke();
    ctx.restore();
    renderer.drawTrackCard(def, builtTracks[i], rect.x + 14, rect.y + 12, 250, 142);
    text(ctx, def.name, rect.x + 282, rect.y + 34, 20, '#ffffff', 'left', 900);
    text(ctx, def.tagline, rect.x + 282, rect.y + 62, 12.5, '#ced4da', 'left', 600);
    const best = ui.bests[def.id];
    text(ctx, best ? `BEST LAP ${formatTime(best)}` : 'NO LAP SET YET', rect.x + 282, rect.y + 92, 14, ACCENT, 'left', 800);
    text(ctx, '3 LAPS · START/FINISH ON THE MAIN STRAIGHT', rect.x + 282, rect.y + 118, 11.5, '#adb5bd', 'left', 600);
    if (selected) text(ctx, 'SELECTED', rect.x + rect.w - 14, rect.y + 24, 12, ACCENT, 'right', 900);
  });

  button(ctx, buttons.start, 'START RACE', true);
  text(ctx, 'WASD / arrows drive · SPACE handbrake drift · SHIFT nitro · R reset to track · P pause · M mute', 640, 700, 13, '#e9ecef', 'center', 600);
}

/** Race instruments over the world frame. */
export function drawRaceHud(ctx, renderer, state, ui) {
  const player = state.player;
  // Position and lap, top-left.
  panel(ctx, 16, 14, 196, 118);
  text(ctx, 'POSITION', 30, 34, 13, '#adb5bd', 'left', 800);
  text(ctx, `${player.position}/8`, 28, 72, 52, '#ffffff', 'left', 900);
  text(ctx, `LAP ${player.lap}/${RACE_LAPS}`, 30, 112, 20, ACCENT, 'left', 900);
  // Clocks, top-centre.
  panel(ctx, 470, 14, 340, 86);
  text(ctx, formatTime(state.time), 640, 42, 34, '#ffffff', 'center', 900);
  const last = player.lastLap ? formatTime(player.lastLap) : '--:--.---';
  const best = player.bestLap ? formatTime(player.bestLap) : '--:--.---';
  text(ctx, `LAST ${last}   BEST ${best}`, 640, 78, 15, '#ced4da', 'center', 700);
  // Minimap, top-right.
  panel(ctx, 1006, 14, 258, 196);
  text(ctx, state.track.def.name, 1135, 32, 13, ACCENT, 'center', 900);
  renderer.drawMinimap(state, 1018, 44, 234, 156);
  // Position tower, bottom-left.
  const { order } = playerGaps(state);
  panel(ctx, 16, 452, 212, 252);
  text(ctx, 'RACE ORDER', 30, 472, 13, '#adb5bd', 'left', 800);
  order.forEach((car, i) => {
    const y = 496 + i * 25;
    if (car.isPlayer) {
      ctx.save();
      ctx.fillStyle = 'rgba(255,210,63,0.2)';
      ctx.beginPath(); ctx.roundRect(24, y - 11, 196, 22, 6); ctx.fill();
      ctx.restore();
    }
    text(ctx, `${i + 1}`, 34, y, 15, '#ffffff', 'left', 900);
    ctx.save();
    ctx.fillStyle = car.body;
    ctx.beginPath(); ctx.roundRect(54, y - 6, 16, 12, 3); ctx.fill();
    ctx.restore();
    text(ctx, car.name, 78, y, 14, car.isPlayer ? ACCENT : '#f1f3f5', 'left', 800);
    // One meaning down the whole column: seconds behind the leader.
    let gapText = '';
    if (state.phase === 'countdown') gapText = '—';
    else if (i === 0) gapText = car.finished ? formatTime(car.finishTime) : 'LEADER';
    else if (car.finished && order[0].finished) gapText = formatGap(car.finishTime - order[0].finishTime);
    else gapText = formatGap(Math.max(0, (order[0].totalDist - car.totalDist) / 235));
    text(ctx, gapText, 218, y, 12.5, '#ced4da', 'right', 700);
  });
  // Speedometer and nitro, bottom-right.
  panel(ctx, 1016, 520, 248, 184);
  text(ctx, `${speedToKmh(player.forwardSpeed)}`, 1236, 582, 64, '#ffffff', 'right', 900);
  text(ctx, 'km/h', 1236, 622, 16, '#adb5bd', 'right', 800);
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.roundRect(1032, 632, 216, 12, 6); ctx.fill();
  ctx.fillStyle = player.boosting ? '#4dd8ff' : ACCENT;
  ctx.beginPath(); ctx.roundRect(1032, 632, 216 * Math.min(1, Math.abs(player.forwardSpeed) / 380), 12, 6); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.roundRect(1032, 656, 216, 14, 7); ctx.fill();
  ctx.fillStyle = '#4dd8ff';
  ctx.beginPath(); ctx.roundRect(1032, 656, 216 * (player.nitro / 100), 14, 7); ctx.fill();
  ctx.restore();
  text(ctx, 'NITRO · SHIFT', 1032, 684, 12, '#a5e8ff', 'left', 800);
  if (player.drafting) text(ctx, 'SLIPSTREAM!', 1248, 684, 13, '#4dd8ff', 'right', 900);
  else if (player.drifting) text(ctx, 'DRIFT!', 1248, 684, 13, ACCENT, 'right', 900);

  // Centre messages.
  if (state.phase === 'countdown') {
    panel(ctx, 490, 128, 300, 150);
    text(ctx, 'GET READY', 640, 152, 18, ACCENT, 'center', 900);
    for (let i = 0; i < 3; i += 1) {
      ctx.save();
      ctx.fillStyle = i < state.lights ? '#e63b2e' : '#3a3f47';
      ctx.beginPath(); ctx.arc(580 + i * 60, 192, 20, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#14181f'; ctx.lineWidth = 3; ctx.stroke();
      ctx.restore();
    }
    text(ctx, 'HOLD W — KEEP THE REV IN THE GREEN', 640, 232, 12.5, '#e9ecef', 'center', 700);
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath(); ctx.roundRect(520, 248, 240, 14, 7); ctx.fill();
    ctx.fillStyle = 'rgba(55,178,77,0.75)';
    ctx.fillRect(520 + 240 * 0.62, 248, 240 * 0.34, 14);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(520 + 240 * (player.rev / 100) - 2, 245, 4, 20);
    ctx.restore();
  } else if (state.bannerT > 0 && state.banner) {
    const alpha = Math.min(1, state.bannerT / 0.5);
    ctx.save();
    ctx.globalAlpha = alpha;
    text(ctx, state.banner, 640, 150, state.banner === 'FINISH' ? 64 : 40, state.banner === 'FINISH' ? ACCENT : '#ffffff', 'center', 900);
    ctx.restore();
  }
  if (player.wrongWay && state.phase === 'race') {
    text(ctx, 'WRONG WAY!', 640, 300, 34, '#ff6b6b', 'center', 900);
  } else if (player.offTrack && state.phase === 'race' && player.speed > 60) {
    text(ctx, 'OFF TRACK — GRIP LOST', 640, 300, 17, '#ffb3b3', 'center', 800);
  }
  if (state.phase === 'race' && state.time < 7) {
    text(ctx, 'W accelerate · S brake · A/D steer · SPACE drift · SHIFT nitro · R reset', 640, 700, 13, 'rgba(248,249,250,0.85)', 'center', 600);
  }
  if (ui.muted) text(ctx, 'MUTED (M)', 640, 118, 13, '#adb5bd', 'center', 700);
}

/** Pause overlay. */
export function drawPause(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,12,18,0.62)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.restore();
  text(ctx, 'PAUSED', 640, 250, 54, '#ffffff', 'center', 900);
  text(ctx, 'The field waits with you.', 640, 292, 16, '#ced4da', 'center', 600);
  for (const rect of pauseButtons()) button(ctx, rect, rect.label, rect.id === 'resume');
}

/** Results table after the player crosses the line for the last time. */
export function drawResults(ctx, state, ui) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,12,18,0.55)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.restore();
  const playerResult = state.results.find((r) => r.isPlayer);
  const pos = playerResult.position;
  const headline = pos === 1 ? 'VICTORY!' : pos <= 3 ? `PODIUM — P${pos}` : `FINISH — P${pos}`;
  panel(ctx, 290, 64, 700, 530);
  text(ctx, headline, 640, 112, 48, pos === 1 ? ACCENT : '#ffffff', 'center', 900);
  text(ctx, `${state.track.def.name} · ${RACE_LAPS} LAPS · YOUR TIME ${formatTime(playerResult.time)} · BEST LAP ${formatTime(playerResult.bestLap)}`, 640, 152, 15, '#ced4da', 'center', 700);
  text(ctx, 'POS', 340, 188, 13, '#adb5bd', 'left', 800);
  text(ctx, 'DRIVER', 420, 188, 13, '#adb5bd', 'left', 800);
  text(ctx, 'TIME / GAP', 760, 188, 13, '#adb5bd', 'right', 800);
  text(ctx, 'BEST LAP', 940, 188, 13, '#adb5bd', 'right', 800);
  state.results.forEach((row, i) => {
    const y = 220 + i * 42;
    if (row.isPlayer) {
      ctx.save();
      ctx.fillStyle = 'rgba(255,210,63,0.2)';
      ctx.beginPath(); ctx.roundRect(320, y - 17, 640, 36, 8); ctx.fill();
      ctx.restore();
    }
    text(ctx, `${row.position}`, 340, y, 20, row.position === 1 ? ACCENT : '#ffffff', 'left', 900);
    ctx.save();
    ctx.fillStyle = row.body;
    ctx.beginPath(); ctx.roundRect(392, y - 8, 22, 16, 4); ctx.fill();
    ctx.restore();
    text(ctx, row.name, 424, y, 18, row.isPlayer ? ACCENT : '#f1f3f5', 'left', 800);
    const timeText = row.position === 1 ? formatTime(row.time) : row.finished ? formatGap(row.gap) : `${formatGap(row.gap)}*`;
    text(ctx, timeText, 760, y, 17, '#e9ecef', 'right', 700);
    text(ctx, row.bestLap ? formatTime(row.bestLap) : '--:--.---', 940, y, 15, '#ced4da', 'right', 700);
  });
  text(ctx, '* still racing when you finished — gap projected from track distance', 640, 570, 12, '#adb5bd', 'center', 600);
  for (const rect of resultsButtons()) button(ctx, rect, rect.label, rect.id === 'again');
  if (ui.newBest) text(ctx, 'NEW BEST LAP FOR THIS CIRCUIT!', 640, 596, 15, ACCENT, 'center', 900);
}
