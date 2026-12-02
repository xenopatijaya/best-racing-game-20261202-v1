// World rendering: the circuit is painted once onto an offscreen canvas
// (asphalt, curbs, water, trees, grandstands, signs), skid marks accumulate
// on a second layer, and each frame blits the camera window, then draws
// particles and the eight cars with distinct silhouettes.

import { CAMERA_BASE_WIDTH, ROAD_HALF_WIDTH, VIEW_HEIGHT, VIEW_WIDTH } from './config.js';
import { createRng } from './race.js';
import { pointAt } from './track.js';

const CAR_NUMBERS = { YOU: '7', VEX: '1', MIRA: '12', KODA: '23', JUNO: '4', RHEA: '9', TAJ: '31', SOL: '18' };

function trackPath(ctx, track, step = 2) {
  ctx.beginPath();
  for (let i = 0; i < track.count; i += step) {
    const [x, y] = track.points[i];
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function minDistToTrack(track, x, y) {
  let best = Infinity;
  for (let i = 0; i < track.count; i += 6) {
    const dx = x - track.points[i][0];
    const dy = y - track.points[i][1];
    const d = dx * dx + dy * dy;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

function paintScenery(ctx, track, rng) {
  const { bounds } = track;
  const coast = track.def.theme === 'coast';
  // Ground.
  const ground = ctx.createLinearGradient(bounds.minX, bounds.minY, bounds.maxX, bounds.maxY);
  if (coast) { ground.addColorStop(0, '#3d8b4f'); ground.addColorStop(1, '#2c6e3e'); }
  else { ground.addColorStop(0, '#b8a06a'); ground.addColorStop(1, '#9a8552'); }
  ctx.fillStyle = ground;
  ctx.fillRect(bounds.minX, bounds.minY, bounds.maxX - bounds.minX, bounds.maxY - bounds.minY);
  // Mow / dust bands.
  ctx.save();
  ctx.globalAlpha = 0.07;
  ctx.fillStyle = '#ffffff';
  for (let x = bounds.minX; x < bounds.maxX; x += 190) ctx.fillRect(x, bounds.minY, 95, bounds.maxY - bounds.minY);
  ctx.restore();
  if (coast) {
    // Sea along the east with a wavy shoreline and a sand band.
    ctx.beginPath();
    const shoreX = bounds.maxX - 430;
    ctx.moveTo(shoreX, bounds.minY);
    for (let y = bounds.minY; y <= bounds.maxY; y += 60) {
      ctx.lineTo(shoreX + Math.sin(y * 0.006) * 55, y);
    }
    ctx.lineTo(bounds.maxX, bounds.maxY);
    ctx.lineTo(bounds.maxX, bounds.minY);
    ctx.closePath();
    const sea = ctx.createLinearGradient(shoreX, 0, bounds.maxX, 0);
    sea.addColorStop(0, '#2fb3c9');
    sea.addColorStop(1, '#14708f');
    ctx.fillStyle = sea;
    ctx.fill();
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = '#e8fbff';
    ctx.lineWidth = 5;
    for (let i = 0; i < 26; i += 1) {
      const wx = shoreX + 60 + rng() * 300;
      const wy = bounds.minY + rng() * (bounds.maxY - bounds.minY);
      ctx.beginPath();
      ctx.arc(wx, wy, 16 + rng() * 22, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = '#e8d9a0';
    ctx.lineWidth = 26;
    ctx.beginPath();
    for (let y = bounds.minY; y <= bounds.maxY; y += 60) {
      const x = shoreX + Math.sin(y * 0.006) * 55;
      if (y === bounds.minY) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Speckle texture so big flat areas still read as ground.
  ctx.save();
  ctx.globalAlpha = 0.08;
  ctx.fillStyle = coast ? '#173d22' : '#6e5a33';
  for (let i = 0; i < 900; i += 1) {
    const x = bounds.minX + rng() * (bounds.maxX - bounds.minX);
    const y = bounds.minY + rng() * (bounds.maxY - bounds.minY);
    ctx.fillRect(x, y, 5 + rng() * 9, 3 + rng() * 5);
  }
  ctx.restore();
}

function paintRoad(ctx, track) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Runoff apron, then asphalt, then painted edges.
  trackPath(ctx, track);
  ctx.strokeStyle = track.def.theme === 'coast' ? '#c9b98a' : '#8d7a52';
  ctx.lineWidth = ROAD_HALF_WIDTH * 2 + 86;
  ctx.stroke();
  trackPath(ctx, track);
  ctx.strokeStyle = '#33373d';
  ctx.lineWidth = ROAD_HALF_WIDTH * 2;
  ctx.stroke();
  trackPath(ctx, track);
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = ROAD_HALF_WIDTH * 2 - 14;
  ctx.stroke();
  // Curbs on the bends: alternating red and white blocks just outside the edge.
  for (let i = 0; i < track.count; i += 3) {
    if (Math.abs(track.curvature[i]) < 0.0022) continue;
    const [x, y] = track.points[i];
    const nx = track.normal[i * 2];
    const ny = track.normal[i * 2 + 1];
    const tx = track.tangent[i * 2];
    const ty = track.tangent[i * 2 + 1];
    for (const side of [-1, 1]) {
      const cx = x + nx * side * (ROAD_HALF_WIDTH + 7);
      const cy = y + ny * side * (ROAD_HALF_WIDTH + 7);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.atan2(ty, tx));
      ctx.fillStyle = (Math.floor(i / 3) % 2 === 0) ? '#d92b2b' : '#f4f6f8';
      ctx.fillRect(-9, -5, 18, 10);
      ctx.restore();
    }
  }
  // Edge lines and centre dashes.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i < track.count; i += 2) {
      const [x, y] = track.points[i];
      const px = x + track.normal[i * 2] * side * (ROAD_HALF_WIDTH - 3);
      const py = y + track.normal[i * 2 + 1] * side * (ROAD_HALF_WIDTH - 3);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle = '#f4f6f8';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  ctx.save();
  ctx.setLineDash([26, 30]);
  trackPath(ctx, track);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();
  // Start / finish checker strip.
  const start = pointAt(track, 0, 0);
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(start.heading);
  const cell = 15;
  for (let r = 0; r < 2; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#101216' : '#f8f9fa';
      ctx.fillRect(-cell + r * cell, -ROAD_HALF_WIDTH + c * cell, cell, cell);
    }
  }
  ctx.restore();
}

function paintFurniture(ctx, track, rng) {
  const coast = track.def.theme === 'coast';
  // Trees / palms / rocks kept clear of the road and runoff.
  let placed = 0;
  let guard = 0;
  while (placed < 150 && guard < 2400) {
    guard += 1;
    const x = track.bounds.minX + rng() * (track.bounds.maxX - track.bounds.minX);
    const y = track.bounds.minY + rng() * (track.bounds.maxY - track.bounds.minY);
    if (minDistToTrack(track, x, y) < ROAD_HALF_WIDTH + 78) continue;
    if (coast && x > track.bounds.maxX - 470) continue;
    placed += 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(5, 7, 17, 11, 0, 0, Math.PI * 2); ctx.fill();
    if (!coast && rng() < 0.55) {
      ctx.fillStyle = '#7d7466';
      ctx.beginPath();
      const r = 12 + rng() * 16;
      for (let k = 0; k < 6; k += 1) {
        const a = (k / 6) * Math.PI * 2;
        const rr = r * (0.7 + rng() * 0.5);
        if (k === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath(); ctx.ellipse(-3, -4, r * 0.45, r * 0.3, -0.5, 0, Math.PI * 2); ctx.fill();
    } else if (coast && rng() < 0.4) {
      ctx.strokeStyle = '#7a5230';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(0, 8); ctx.quadraticCurveTo(4, -4, 9, -12); ctx.stroke();
      ctx.strokeStyle = '#2f9e44';
      ctx.lineWidth = 4;
      for (let k = 0; k < 6; k += 1) {
        const a = (k / 6) * Math.PI * 2 + rng() * 0.4;
        ctx.beginPath();
        ctx.moveTo(9, -12);
        ctx.quadraticCurveTo(9 + Math.cos(a) * 14, -12 + Math.sin(a) * 8 - 4, 9 + Math.cos(a) * 24, -12 + Math.sin(a) * 13 + 4);
        ctx.stroke();
      }
    } else {
      const greens = coast ? ['#2f9e44', '#37b24d', '#27963c'] : ['#5c7a3a', '#6b8a44', '#4e6b30'];
      for (let k = 0; k < 3; k += 1) {
        ctx.fillStyle = greens[k % greens.length];
        ctx.beginPath();
        ctx.arc((rng() - 0.5) * 12, (rng() - 0.5) * 12, 11 + rng() * 8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath(); ctx.arc(-4, -5, 7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  // Tyre stacks on corner outsides.
  for (let i = 0; i < track.count; i += 9) {
    if (Math.abs(track.curvature[i]) < 0.004) continue;
    const side = track.curvature[i] > 0 ? -1 : 1;
    const [x, y] = track.points[i];
    const cx = x + track.normal[i * 2] * side * (ROAD_HALF_WIDTH + 52);
    const cy = y + track.normal[i * 2 + 1] * side * (ROAD_HALF_WIDTH + 52);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(3, 4, 13, 8, 0, 0, Math.PI * 2); ctx.fill();
    for (let s = 0; s < 3; s += 1) {
      ctx.fillStyle = s === 1 ? '#e9ecef' : '#212529';
      ctx.beginPath(); ctx.arc(0, -s * 5, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#495057';
      ctx.beginPath(); ctx.arc(0, -s * 5, 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  // Grandstand and pit boxes on the outside of the start straight, clear
  // of the infield bend so the grid reads cleanly.
  const stand = pointAt(track, -170, 196);
  ctx.save();
  ctx.translate(stand.x, stand.y);
  ctx.rotate(stand.heading);
  ctx.fillStyle = '#343a40';
  ctx.fillRect(-150, -34, 300, 68);
  ctx.fillStyle = '#495057';
  ctx.fillRect(-150, -34, 300, 10);
  const crowd = ['#ffd23f', '#e63b2e', '#4dabf7', '#f8f9fa', '#ff922b'];
  for (let i = 0; i < 260; i += 1) {
    ctx.fillStyle = crowd[Math.floor(rng() * crowd.length)];
    ctx.fillRect(-144 + rng() * 288, -20 + rng() * 46, 4, 4);
  }
  ctx.fillStyle = '#f8f9fa';
  ctx.font = 'bold 17px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(track.def.name, 0, -42);
  ctx.restore();
  for (let b = 0; b < 4; b += 1) {
    const box = pointAt(track, -60 + b * 62, 128);
    ctx.save();
    ctx.translate(box.x, box.y);
    ctx.rotate(box.heading);
    ctx.fillStyle = '#e9ecef';
    ctx.fillRect(-24, -13, 48, 26);
    ctx.fillStyle = '#212529';
    ctx.fillRect(-24, -13, 48, 6);
    ctx.restore();
  }
  // Corner name boards.
  for (const corner of track.def.corners) {
    const p = pointAt(track, corner.at * track.length, ROAD_HALF_WIDTH + 96);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.heading);
    ctx.fillStyle = '#14181f';
    ctx.fillRect(-62, -15, 124, 30);
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 2;
    ctx.strokeRect(-62, -15, 124, 30);
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(corner.label, 0, 1);
    ctx.restore();
  }
  // Start gantry posts (lights are drawn live over these).
  const g = pointAt(track, 0, 0);
  ctx.save();
  ctx.translate(g.x, g.y);
  ctx.rotate(g.heading);
  ctx.fillStyle = '#14181f';
  ctx.fillRect(-6, -ROAD_HALF_WIDTH - 26, 12, 18);
  ctx.fillRect(-6, ROAD_HALF_WIDTH + 8, 12, 18);
  ctx.fillRect(-8, -ROAD_HALF_WIDTH - 26, 16, (ROAD_HALF_WIDTH + 26) * 2);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.save();
  ctx.translate(0, 0);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('START · FINISH', 0, 5);
  ctx.restore();
  ctx.restore();
}

function drawWheel(ctx, x, y, steerAngle, big) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(steerAngle);
  ctx.fillStyle = '#14161a';
  const w = big ? 11 : 9;
  const l = big ? 15 : 12;
  ctx.fillRect(-l / 2, -w / 2, l, w);
  ctx.fillStyle = '#ced4da';
  ctx.fillRect(-2, -2, 4, 4);
  ctx.restore();
}

function drawCarShape(ctx, car) {
  const { body, trim, dark, kind } = car;
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(3, 5, 21, 12, 0, 0, Math.PI * 2); ctx.fill();
  const steerAngle = car.steerVis * 0.42;
  if (kind === 'formula') {
    drawWheel(ctx, 13, -13, steerAngle, true);
    drawWheel(ctx, 13, 13, steerAngle, true);
    drawWheel(ctx, -14, -13, 0, true);
    drawWheel(ctx, -14, 13, 0, true);
    const grad = ctx.createLinearGradient(0, -8, 0, 8);
    grad.addColorStop(0, body); grad.addColorStop(1, dark);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(24, 0); ctx.lineTo(10, -4); ctx.lineTo(-6, -6); ctx.lineTo(-16, -7);
    ctx.lineTo(-16, 7); ctx.lineTo(-6, 6); ctx.lineTo(10, 4);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = trim;
    ctx.fillRect(8, -2, 14, 4);
    ctx.fillStyle = '#101216';
    ctx.beginPath(); ctx.ellipse(-2, 0, 7, 4.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = trim;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(-2, 0, 5.5, -0.9, 0.9); ctx.stroke();
    ctx.fillStyle = dark;
    ctx.fillRect(-19, -11, 5, 22);
    ctx.fillStyle = body;
    ctx.fillRect(19, -9, 4, 18);
  } else if (kind === 'rally') {
    drawWheel(ctx, 12, -11, steerAngle, false);
    drawWheel(ctx, 12, 11, steerAngle, false);
    drawWheel(ctx, -12, -11, 0, false);
    drawWheel(ctx, -12, 11, 0, false);
    const grad = ctx.createLinearGradient(0, -11, 0, 11);
    grad.addColorStop(0, body); grad.addColorStop(1, dark);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(-19, -11, 38, 22, 5);
    ctx.fill();
    ctx.fillStyle = trim;
    ctx.save();
    ctx.beginPath(); ctx.roundRect(-19, -11, 38, 22, 5); ctx.clip();
    ctx.rotate(0.5);
    ctx.fillRect(-26, -4, 52, 8);
    ctx.restore();
    ctx.fillStyle = '#16202b';
    ctx.beginPath(); ctx.roundRect(-7, -8, 15, 16, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(-4, -6, 5, 12);
    ctx.fillStyle = dark;
    ctx.fillRect(-3, -4, 7, 8);
    ctx.fillStyle = '#ffe066';
    ctx.fillRect(17, -8, 3, 5);
    ctx.fillRect(17, 3, 3, 5);
    ctx.fillStyle = dark;
    ctx.fillRect(-20, -12, 3, 24);
  } else {
    drawWheel(ctx, 12, -10.5, steerAngle, false);
    drawWheel(ctx, 12, 10.5, steerAngle, false);
    drawWheel(ctx, -12, -10.5, 0, false);
    drawWheel(ctx, -12, 10.5, 0, false);
    const grad = ctx.createLinearGradient(0, -11, 0, 11);
    grad.addColorStop(0, body); grad.addColorStop(1, dark);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.quadraticCurveTo(19, -8, 10, -10);
    ctx.lineTo(-14, -10);
    ctx.quadraticCurveTo(-19, -8, -19, 0);
    ctx.quadraticCurveTo(-19, 8, -14, 10);
    ctx.lineTo(10, 10);
    ctx.quadraticCurveTo(19, 8, 20, 0);
    ctx.fill();
    ctx.fillStyle = trim;
    ctx.fillRect(-16, -2.5, 32, 5);
    ctx.fillStyle = '#16202b';
    ctx.beginPath(); ctx.ellipse(0, 0, 9, 6.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath(); ctx.ellipse(3, -2, 4, 2.4, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = dark;
    ctx.fillRect(-20, -12, 4, 24);
    ctx.fillStyle = '#ffe066';
    ctx.beginPath(); ctx.arc(17, -6, 2.2, 0, Math.PI * 2); ctx.arc(17, 6, 2.2, 0, Math.PI * 2); ctx.fill();
  }
  // Number roundel.
  ctx.fillStyle = '#f8f9fa';
  ctx.beginPath(); ctx.arc(kind === 'formula' ? 4 : -11, 0, 5.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#14181f';
  ctx.font = 'bold 7px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(CAR_NUMBERS[car.name] || '0', kind === 'formula' ? 4 : -11, 0.5);
}

/** Create the renderer bound to the game canvas. */
export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let staticLayer = null;
  let skidLayer = null;
  let skidCtx = null;
  let track = null;

  function setTrack(nextTrack, seed) {
    track = nextTrack;
    const { bounds } = track;
    const w = Math.ceil(bounds.maxX - bounds.minX);
    const h = Math.ceil(bounds.maxY - bounds.minY);
    staticLayer = document.createElement('canvas');
    staticLayer.width = w;
    staticLayer.height = h;
    const sctx = staticLayer.getContext('2d');
    sctx.translate(-bounds.minX, -bounds.minY);
    const rng = createRng(seed);
    paintScenery(sctx, track, rng);
    paintRoad(sctx, track);
    paintFurniture(sctx, track, rng);
    skidLayer = document.createElement('canvas');
    skidLayer.width = w;
    skidLayer.height = h;
    skidCtx = skidLayer.getContext('2d');
    skidCtx.translate(-bounds.minX, -bounds.minY);
  }

  function resetSkids() {
    if (!skidCtx || !track) return;
    skidCtx.save();
    skidCtx.setTransform(1, 0, 0, 1, 0, 0);
    skidCtx.clearRect(0, 0, skidLayer.width, skidLayer.height);
    skidCtx.restore();
  }

  function stampSkids(state) {
    if (!skidCtx) return;
    skidCtx.fillStyle = 'rgba(18,18,20,0.34)';
    for (const car of state.cars) {
      if (!car.drifting && car.slide < 0.3) continue;
      if (car.offTrack) continue;
      const fx = Math.cos(car.heading);
      const fy = Math.sin(car.heading);
      const rx = -fy;
      const ry = fx;
      for (const side of [-1, 1]) {
        const wx = car.x - fx * 12 + rx * side * 9;
        const wy = car.y - fy * 12 + ry * side * 9;
        skidCtx.beginPath();
        skidCtx.ellipse(wx, wy, 5.5, 3, car.heading, 0, Math.PI * 2);
        skidCtx.fill();
      }
    }
  }

  function raceCamera(state) {
    const player = state.player;
    const speedRatio = Math.min(1, Math.abs(player.forwardSpeed) / 340);
    const width = CAMERA_BASE_WIDTH * (1 + speedRatio * 0.13 + (player.boosting ? 0.05 : 0));
    const scale = VIEW_WIDTH / width;
    let cx = player.x + player.vx * 0.32;
    let cy = player.y + player.vy * 0.32;
    const viewW = VIEW_WIDTH / scale;
    const viewH = VIEW_HEIGHT / scale;
    const b = track.bounds;
    cx = Math.max(b.minX + viewW / 2 - 80, Math.min(b.maxX - viewW / 2 + 80, cx));
    cy = Math.max(b.minY + viewH / 2 - 80, Math.min(b.maxY - viewH / 2 + 80, cy));
    if (state.shake > 0) {
      cx += Math.sin(state.time * 91) * state.shake * 7;
      cy += Math.cos(state.time * 113) * state.shake * 7;
    }
    return { cx, cy, scale };
  }

  function overviewCamera() {
    const b = track.bounds;
    const scale = Math.min(VIEW_WIDTH / (b.maxX - b.minX), VIEW_HEIGHT / (b.maxY - b.minY)) * 0.99;
    return { cx: (b.minX + b.maxX) / 2, cy: (b.minY + b.maxY) / 2, scale };
  }

  function blitWorld(camera) {
    const b = track.bounds;
    ctx.save();
    ctx.translate(VIEW_WIDTH / 2, VIEW_HEIGHT / 2);
    ctx.scale(camera.scale, camera.scale);
    ctx.translate(-camera.cx, -camera.cy);
    ctx.drawImage(staticLayer, b.minX, b.minY);
    ctx.drawImage(skidLayer, b.minX, b.minY);
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      const t = p.life / p.maxLife;
      if (p.kind === 'smoke') {
        ctx.fillStyle = `rgba(230,234,238,${0.4 * t})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.6 - t), 0, Math.PI * 2); ctx.fill();
      } else if (p.kind === 'dust') {
        ctx.fillStyle = `rgba(196,168,110,${0.45 * t})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.5 - t), 0, Math.PI * 2); ctx.fill();
      } else if (p.kind === 'spark') {
        ctx.strokeStyle = `rgba(255,209,63,${t})`;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); ctx.stroke();
      } else if (p.kind === 'flame') {
        ctx.fillStyle = t > 0.5 ? 'rgba(255,146,43,0.85)' : 'rgba(64,200,255,0.8)';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * t, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function drawCars(state, showNames) {
    const order = [...state.cars].sort((a, b) => a.y - b.y);
    for (const car of order) {
      ctx.save();
      ctx.translate(car.x, car.y);
      ctx.rotate(car.heading);
      drawCarShape(ctx, car);
      ctx.restore();
      if (showNames) {
        ctx.font = 'bold 11px Arial, sans-serif';
        ctx.textAlign = 'center';
        const label = car.isPlayer ? 'YOU' : car.name;
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(10,12,16,0.75)';
        ctx.strokeText(label, car.x, car.y - 26);
        ctx.fillStyle = car.isPlayer ? '#ffd23f' : '#f8f9fa';
        ctx.fillText(label, car.x, car.y - 26);
      }
      if (car.isPlayer) {
        const bob = Math.sin(state.time * 6) * 2;
        ctx.fillStyle = '#ffd23f';
        ctx.beginPath();
        ctx.moveTo(car.x - 8, car.y - 40 + bob);
        ctx.lineTo(car.x + 8, car.y - 40 + bob);
        ctx.lineTo(car.x, car.y - 30 + bob);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  function drawGantryLights(state) {
    if (state.phase !== 'countdown') return;
    const g = pointAt(track, 0, 0);
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(g.heading);
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i < state.lights ? '#e63b2e' : '#3a3f47';
      ctx.beginPath();
      ctx.arc(0, -34 + i * 34, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#14181f';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSpeedStreaks(state) {
    const speedRatio = Math.abs(state.player.forwardSpeed) / 360;
    if (speedRatio < 0.62 || state.phase !== 'race') return;
    ctx.save();
    ctx.strokeStyle = `rgba(255,255,255,${(speedRatio - 0.62) * 0.55})`;
    ctx.lineWidth = 2;
    const t = state.time * 900;
    for (let i = 0; i < 14; i += 1) {
      const y = ((i * 173 + t * (1 + (i % 3) * 0.4)) % VIEW_HEIGHT);
      const x = (i % 2 === 0) ? 8 + (i * 37) % 90 : VIEW_WIDTH - 98 + (i * 41) % 90;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 34 + speedRatio * 30);
      ctx.stroke();
    }
    ctx.restore();
  }

  return {
    setTrack,
    resetSkids,
    /** Full race frame: camera follows the player. */
    drawRace(state) {
      stampSkids(state);
      const camera = raceCamera(state);
      ctx.fillStyle = '#1d2b1f';
      ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
      blitWorld(camera);
      drawGantryLights(state);
      drawParticles(state);
      drawCars(state, true);
      ctx.restore();
      drawSpeedStreaks(state);
      return camera;
    },
    /** Whole-circuit frame for the title attract mode. */
    drawOverview(state) {
      const camera = overviewCamera();
      ctx.fillStyle = '#1d2b1f';
      ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
      blitWorld(camera);
      drawParticles(state);
      drawCars(state, false);
      ctx.restore();
      return camera;
    },
    /** Miniature circuit map with live dots, drawn in screen space. */
    drawMinimap(state, x, y, w, h) {
      const b = track.bounds;
      const scale = Math.min(w / (b.maxX - b.minX), h / (b.maxY - b.minY));
      const ox = x + (w - (b.maxX - b.minX) * scale) / 2;
      const oy = y + (h - (b.maxY - b.minY) * scale) / 2;
      const map = (wx, wy) => [ox + (wx - b.minX) * scale, oy + (wy - b.minY) * scale];
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < track.count; i += 4) {
        const [mx, my] = map(track.points[i][0], track.points[i][1]);
        if (i === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
      }
      ctx.closePath();
      ctx.strokeStyle = '#f8f9fa';
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.strokeStyle = '#343a40';
      ctx.lineWidth = 4.5;
      ctx.stroke();
      const [sx, sy] = map(track.points[0][0], track.points[0][1]);
      ctx.fillStyle = '#ffd23f';
      ctx.fillRect(sx - 3, sy - 3, 6, 6);
      for (const car of state.cars) {
        const [mx, my] = map(car.x, car.y);
        ctx.fillStyle = car.body;
        ctx.beginPath(); ctx.arc(mx, my, car.isPlayer ? 4.6 : 3.2, 0, Math.PI * 2); ctx.fill();
        if (car.isPlayer) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }
      }
      ctx.restore();
    },
    /** Static miniature of a circuit for the menu track cards. */
    drawTrackCard(trackDef, built, x, y, w, h) {
      const b = built.bounds;
      const scale = Math.min(w / (b.maxX - b.minX), h / (b.maxY - b.minY));
      const ox = x + (w - (b.maxX - b.minX) * scale) / 2;
      const oy = y + (h - (b.maxY - b.minY) * scale) / 2;
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < built.count; i += 4) {
        const mx = ox + (built.points[i][0] - b.minX) * scale;
        const my = oy + (built.points[i][1] - b.minY) * scale;
        if (i === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
      }
      ctx.closePath();
      ctx.strokeStyle = '#f8f9fa';
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.restore();
      return trackDef;
    },
  };
}
