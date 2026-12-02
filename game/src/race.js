// Race simulation: arcade car physics with grip and drift, seven AI rivals
// that brake for corners and fight for the racing line, lap timing, live
// positions, slipstream, nitro and the countdown start. Pure simulation —
// this file never draws; render.js and hud.js read the state it produces.

import { BARRIER_MARGIN, FIELD_SIZE, RACE_LAPS, RIVALS, ROAD_HALF_WIDTH } from './config.js';
import { curvatureAhead, locateOnTrack, onRoad, pointAt } from './track.js';

export const EV_LIGHT = 1;
export const EV_GO = 2;
export const EV_LAP = 4;
export const EV_FINAL_LAP = 8;
export const EV_FINISH = 16;
export const EV_SCRAPE = 32;
export const EV_BUMP = 64;
export const EV_NITRO = 128;
export const EV_POSITION = 256;

const CAR_RADIUS = 17;
const COUNTDOWN_GO = 3.1;

/** Small seeded generator so screenshot scenes repeat frame for frame. */
export function createRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function wrapAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

function makeCar(name, isPlayer, spec, paint, skill, aggression, rng) {
  return {
    name, isPlayer, spec,
    kind: paint.kind, body: paint.body, trim: paint.trim, dark: paint.dark,
    skill, aggression,
    x: 0, y: 0, vx: 0, vy: 0, heading: 0, steerVis: 0,
    idx: 0, arc: 0, lateral: 0, totalDist: 0,
    lap: 1, lapStart: 0, lastLap: null, bestLap: null, lapTimes: [],
    finished: false, finishTime: null, position: FIELD_SIZE,
    nitro: 35, boosting: false, boostT: 0, wheelspinT: 0,
    slide: 0, drifting: false, offTrack: false, scrapeT: 0,
    drafting: false, wrongWay: false, speed: 0, forwardSpeed: 0,
    launchDelay: 0, mistakeT: 0, wobblePhase: rng() * Math.PI * 2,
    rev: 0, bumpT: 0, stuckT: 0, recoverT: 0,
  };
}

/** Fresh race state on the grid: player fifth, fastest rival on pole. */
export function createRace(track, playerDef, rng, demo = false) {
  const player = makeCar('YOU', true, playerDef, playerDef, 1, 0.6, rng);
  const rivals = RIVALS.map((r) => makeCar(r.name, false, {
    topSpeed: 330, accel: 156, brake: 300,
    grip: r.kind === 'rally' ? 8.2 : r.kind === 'formula' ? 6.4 : 7.3,
    steerRate: 2.6,
  }, r, r.skill, r.aggression, rng));
  const gridOrder = [rivals[0], rivals[1], rivals[2], rivals[3], player, rivals[4], rivals[5], rivals[6]];
  const cars = [player, ...rivals];
  const state = {
    track, cars, player, rng, demo,
    phase: demo ? 'race' : 'countdown',
    time: 0, countdownT: 0, lights: 0, goAt: COUNTDOWN_GO + rng() * 0.5,
    particles: [], banner: null, bannerT: 0, results: null,
    playerPosition: 5, shake: 0, revQuality: null,
  };
  gridOrder.forEach((car, slot) => {
    const row = Math.floor(slot / 2);
    const col = slot % 2;
    placeCar(state, car, -58 - row * 66, col === 0 ? -27 : 27);
    car.position = slot + 1;
  });
  if (demo) {
    cars.forEach((car, i) => {
      placeCar(state, car, i * (track.length / FIELD_SIZE) + rng() * 120, (rng() - 0.5) * 40);
      const p = pointAt(track, car.arc, car.lateral);
      car.vx = Math.cos(p.heading) * 200;
      car.vy = Math.sin(p.heading) * 200;
    });
  }
  computePositions(state);
  return state;
}

function placeCar(state, car, arc, lateral) {
  const p = pointAt(state.track, arc, lateral);
  car.x = p.x; car.y = p.y; car.heading = p.heading;
  car.idx = p.index; car.arc = arc; car.lateral = lateral;
  car.totalDist = arc;
  car.vx = 0; car.vy = 0;
}

/** Put a car back on the centreline where it is, rolling slowly. */
export function resetCarToTrack(state, car) {
  const p = pointAt(state.track, car.arc, 0);
  car.x = p.x; car.y = p.y; car.heading = p.heading;
  car.vx = Math.cos(p.heading) * 30;
  car.vy = Math.sin(p.heading) * 30;
  car.lateral = 0;
}

function spawnParticle(state, kind, x, y, vx, vy, life, size) {
  if (state.particles.length > 420) return;
  state.particles.push({ kind, x, y, vx, vy, life, maxLife: life, size });
}

/** AI driver: chase a point on the racing line, brake for the bend ahead. */
export function aiDrive(state, car, dt) {
  const track = state.track;
  const speed = Math.abs(car.forwardSpeed);
  // Recovery: a spun car facing down the track U-turns instead of driving
  // the wrong way, and a beached car reverses out before trying again.
  const tangentHeading = Math.atan2(track.tangent[car.idx * 2 + 1], track.tangent[car.idx * 2]);
  const headingError = wrapAngle(tangentHeading - car.heading);
  if (Math.cos(headingError) < -0.15) {
    car.stuckT = 0;
    return {
      steer: Math.max(-1, Math.min(1, headingError * 2)),
      throttle: speed <= 40, brake: speed > 40, handbrake: false, nitro: false,
    };
  }
  if (car.recoverT > 0) {
    car.recoverT -= dt;
    return { steer: -Math.sign(headingError || 1), throttle: false, brake: true, handbrake: false, nitro: false };
  }
  if (speed < 18 && state.phase === 'race' && state.time > 3) {
    car.stuckT += dt;
    if (car.stuckT > 1.0) { car.recoverT = 0.8; car.stuckT = 0; }
  } else {
    car.stuckT = 0;
  }
  // Short lookahead: the car steers at a point just ahead on the road, so
  // it follows the bend instead of chord-cutting across the infield.
  const lookahead = 26 + speed * 0.34;
  const targetArc = car.totalDist + lookahead;
  const base = pointAt(track, targetArc, 0);
  let offset = base.line + Math.sin(state.time * 0.3 + car.wobblePhase) * 9 * (1.25 - car.skill);
  // Overtaking: swing off the line when a slower car blocks the road ahead,
  // and lift off instead of rear-ending it when the swing has no room.
  let followSpeed = Infinity;
  for (const other of state.cars) {
    if (other === car) continue;
    const gap = other.totalDist - car.totalDist;
    if (gap > 4 && gap < 74 && Math.abs(other.lateral - car.lateral) < 24) {
      const side = car.lateral <= other.lateral ? -1 : 1;
      offset = other.lateral + side * (30 + car.aggression * 14);
      if (gap < 42) followSpeed = Math.abs(other.forwardSpeed) + 10;
      break;
    }
  }
  offset = Math.max(-42, Math.min(42, offset));
  const target = pointAt(track, targetArc, offset);
  const angleDiff = wrapAngle(Math.atan2(target.y - car.y, target.x - car.x) - car.heading);
  const steer = Math.max(-1, Math.min(1, angleDiff * 2.3));

  const latAccel = 235 + (car.spec.grip - 6) * 24;
  const curv = curvatureAhead(track, car.idx, 46 + speed * 1.05);
  let vCorner = Math.sqrt(latAccel / Math.max(curv, 0.00035));
  let pace = car.skill;
  if (!state.demo) {
    const gapToPlayer = state.player.totalDist - car.totalDist;
    pace *= 1 + Math.max(-0.04, Math.min(0.055, gapToPlayer / 3800));
  }
  if (car.mistakeT > 0) { vCorner *= 1.14; car.mistakeT -= dt; }
  else if (state.rng() < 0.00045) car.mistakeT = 0.7;
  const vTarget = Math.min(car.spec.topSpeed * pace, vCorner, followSpeed);
  const nitro = car.nitro > 52 && curv < 0.0016 && Math.abs(angleDiff) < 0.12;
  return {
    steer,
    throttle: car.forwardSpeed < vTarget - 3,
    brake: car.forwardSpeed > vTarget + 12,
    handbrake: Math.abs(angleDiff) > 0.85 && speed > 150 && car.skill > 0.97,
    nitro,
  };
}

function stepCar(state, car, input, dt, events) {
  const spec = car.spec;
  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  const rx = -fy;
  const ry = fx;
  let vf = car.vx * fx + car.vy * fy;
  let vl = car.vx * rx + car.vy * ry;

  car.offTrack = !onRoad(car.lateral);
  const topEff = (spec.topSpeed + (car.boosting ? 78 : 0)) * (car.offTrack ? 0.36 : 1);
  const accelEff = spec.accel * (car.offTrack ? 0.42 : 1) * (car.wheelspinT > 0 ? 0.45 : 1);

  car.boosting = false;
  if (input.nitro && car.nitro > 1 && vf > 40) {
    car.boosting = true;
    car.nitro = Math.max(0, car.nitro - 30 * dt);
    if (car.isPlayer && car.boostT <= 0) events.value |= EV_NITRO;
    car.boostT = 0.25;
    vf += 205 * dt;
    spawnParticle(state, 'flame', car.x - fx * 20, car.y - fy * 20, -fx * 130 + (state.rng() - 0.5) * 30, -fy * 130 + (state.rng() - 0.5) * 30, 0.22, 7);
  } else if (car.boostT > 0) car.boostT -= dt;
  if (car.wheelspinT > 0) car.wheelspinT -= dt;

  if (input.throttle) vf += accelEff * dt;
  if (input.brake) {
    if (vf > 6) vf -= spec.brake * dt;
    else vf = Math.max(-62, vf - 90 * dt);
  }
  if (input.handbrake) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 150 * dt);
  if (car.drafting && input.throttle) vf += 58 * dt;
  const dragK = spec.accel / (spec.topSpeed * spec.topSpeed);
  vf -= dragK * vf * Math.abs(vf) * dt;
  if (vf > topEff) vf -= (vf - topEff) * 2.2 * dt;
  vf -= vf * 0.06 * dt;

  const gripEff = spec.grip * (input.handbrake ? 0.3 : 1) * (car.offTrack ? 0.72 : 1);
  vl *= Math.exp(-gripEff * dt);

  const speedFactor = Math.max(0, Math.min(1, Math.abs(vf) / 110));
  const steerRate = spec.steerRate * (input.handbrake ? 1.35 : 1);
  car.heading += input.steer * steerRate * speedFactor * (vf < 0 ? -1 : 1) * dt;
  car.steerVis += (input.steer - car.steerVis) * Math.min(1, dt * 14);

  // Recompose velocity in the pre-steer basis: the velocity stays fixed in
  // the world while the nose rotates, so a slip angle (and real drift)
  // develops whenever the driver turns faster than the tyres can follow.
  const nfx = fx;
  const nfy = fy;
  car.vx = fx * vf + rx * vl;
  car.vy = fy * vf + ry * vl;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.forwardSpeed = vf;
  car.speed = Math.hypot(car.vx, car.vy);
  car.slide = Math.min(1, Math.abs(vl) / Math.max(70, Math.abs(vf)));
  car.drifting = car.slide > 0.34 && Math.abs(vf) > 80;

  const located = locateOnTrack(state.track, car.x, car.y, car.idx);
  car.idx = located.index;
  const prevArc = car.arc;
  car.arc = located.arc;
  car.lateral = located.lateral;
  let delta = car.arc - prevArc;
  const L = state.track.length;
  if (delta > L / 2) delta -= L;
  if (delta < -L / 2) delta += L;
  // A car covers at most ~7 units a step plus a collision shove; anything
  // larger is a centreline match glitch, never real progress.
  delta = Math.max(-30, Math.min(30, delta));
  // Track limits: progress earned off the asphalt counts at a third rate,
  // so cutting a hairpin across the infield never pays.
  if (Math.abs(car.lateral) > ROAD_HALF_WIDTH + 6 && delta > 0) delta *= 0.3;
  car.totalDist += delta;

  // Barriers: the tyre wall at the edge of the runoff.
  const limit = ROAD_HALF_WIDTH + BARRIER_MARGIN;
  if (Math.abs(car.lateral) > limit) {
    const p = pointAt(state.track, car.arc, Math.sign(car.lateral) * limit);
    car.x = p.x; car.y = p.y;
    const nx = state.track.normal[car.idx * 2];
    const ny = state.track.normal[car.idx * 2 + 1];
    const outward = car.vx * nx + car.vy * ny;
    if (Math.sign(outward) === Math.sign(car.lateral)) {
      car.vx -= nx * outward * 1.25;
      car.vy -= ny * outward * 1.25;
    }
    car.vx *= 0.86; car.vy *= 0.86;
    car.lateral = Math.sign(car.lateral) * limit;
    // Deflect along the wall instead of beaching nose-first: turn the
    // heading partway toward the track direction so the car scrapes
    // along the tyres and keeps rolling.
    const tangentHeading = Math.atan2(state.track.tangent[car.idx * 2 + 1], state.track.tangent[car.idx * 2]);
    let err = wrapAngle(tangentHeading - car.heading);
    if (err > Math.PI / 2) err -= Math.PI;
    if (err < -Math.PI / 2) err += Math.PI;
    car.heading += err * 0.42;
    if (car.scrapeT <= 0) {
      car.scrapeT = 0.4;
      for (let i = 0; i < 5; i += 1) {
        spawnParticle(state, 'spark', car.x, car.y, (state.rng() - 0.5) * 220, (state.rng() - 0.5) * 220, 0.3, 2.5);
      }
      if (car.isPlayer) { events.value |= EV_SCRAPE; state.shake = Math.min(1, state.shake + 0.55); }
    }
  }
  if (car.scrapeT > 0) car.scrapeT -= dt;
  if (car.bumpT > 0) car.bumpT -= dt;

  // Tyre smoke, dust and nitro economy.
  if (car.drifting && !car.offTrack) {
    spawnParticle(state, 'smoke', car.x - nfx * 14, car.y - nfy * 14, -car.vx * 0.12, -car.vy * 0.12, 0.65, 8);
    car.nitro = Math.min(100, car.nitro + 4.5 * dt);
  }
  if (car.offTrack && car.speed > 60) {
    spawnParticle(state, 'dust', car.x, car.y, -car.vx * 0.2 + (state.rng() - 0.5) * 40, -car.vy * 0.2, 0.7, 9);
  }
  if (car.drafting) car.nitro = Math.min(100, car.nitro + 7 * dt);
  if (!car.offTrack && car.speed > 175 && Math.abs(input.steer) > 0.25 && car.scrapeT <= 0) {
    car.nitro = Math.min(100, car.nitro + 2.4 * dt);
  }
  const tangentDot = nfx * state.track.tangent[car.idx * 2] + nfy * state.track.tangent[car.idx * 2 + 1];
  car.wrongWay = tangentDot < -0.35 && car.speed > 45;

  // Laps and the finish.
  const lapNow = state.demo
    ? Math.floor(Math.max(0, car.totalDist) / L) % RACE_LAPS + 1
    : Math.min(RACE_LAPS, Math.floor(Math.max(0, car.totalDist) / L) + 1);
  if (!state.demo && lapNow > car.lap && !car.finished && state.time - car.lapStart > 8) {
    const lapTime = state.time - car.lapStart;
    car.lastLap = lapTime;
    car.lapTimes.push(lapTime);
    if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
    car.lapStart = state.time;
    car.lap = lapNow;
    if (car.isPlayer) {
      events.value |= lapNow === RACE_LAPS ? EV_FINAL_LAP : EV_LAP;
      setBanner(state, lapNow === RACE_LAPS ? 'FINAL LAP' : `LAP ${lapNow} — ${lapTime.toFixed(3)}`);
    }
  } else {
    car.lap = lapNow;
  }
  if (!state.demo && !car.finished && car.totalDist >= RACE_LAPS * L) {
    car.finished = true;
    car.finishTime = state.time;
    const lapTime = state.time - car.lapStart;
    car.lastLap = lapTime;
    car.lapTimes.push(lapTime);
    if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
    if (car.isPlayer) events.value |= EV_FINISH;
  }
}

function setBanner(state, text) {
  state.banner = text;
  state.bannerT = 2.4;
}

function collideCars(state, events) {
  const cars = state.cars;
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = CAR_RADIUS * 2;
      if (dist > 0.01 && dist < minDist) {
        const push = (minDist - dist) / 2;
        const ux = dx / dist;
        const uy = dy / dist;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        const closing = (a.vx - b.vx) * ux + (a.vy - b.vy) * uy;
        a.vx -= ux * closing * 0.32; a.vy -= uy * closing * 0.32;
        b.vx += ux * closing * 0.32; b.vy += uy * closing * 0.32;
        a.vx *= 0.96; a.vy *= 0.96; b.vx *= 0.96; b.vy *= 0.96;
        if (Math.abs(closing) > 55 && a.bumpT <= 0 && b.bumpT <= 0) {
          a.bumpT = 0.5; b.bumpT = 0.5;
          for (let k = 0; k < 4; k += 1) {
            spawnParticle(state, 'spark', (a.x + b.x) / 2, (a.y + b.y) / 2, (state.rng() - 0.5) * 180, (state.rng() - 0.5) * 180, 0.25, 2.2);
          }
          if (a.isPlayer || b.isPlayer) { events.value |= EV_BUMP; state.shake = Math.min(1, state.shake + 0.4); }
        }
      }
    }
  }
}

function updateDrafting(state) {
  for (const car of state.cars) {
    car.drafting = false;
    for (const other of state.cars) {
      if (other === car) continue;
      const gap = other.totalDist - car.totalDist;
      if (gap > 10 && gap < 62 && Math.abs(other.lateral - car.lateral) < 17 && car.speed > 120) {
        car.drafting = true;
        break;
      }
    }
  }
}

/** Rank every car: finishers by time, the rest by distance covered. */
export function computePositions(state) {
  const order = [...state.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalDist - a.totalDist;
  });
  order.forEach((car, i) => { car.position = i + 1; });
  return order;
}

function buildResults(state) {
  const order = computePositions(state);
  const winner = order[0];
  const winnerTime = winner.finished ? winner.finishTime : state.time;
  state.results = order.map((car) => {
    let gap;
    if (car === winner) gap = 0;
    else if (car.finished) gap = car.finishTime - winnerTime;
    else gap = Math.max(0.001, (winner.totalDist - car.totalDist) / 235);
    return {
      name: car.name, isPlayer: car.isPlayer, kind: car.kind, body: car.body,
      position: car.position, finished: car.finished,
      time: car.finished ? car.finishTime : null, gap,
      bestLap: car.bestLap,
    };
  });
}

/** Advance the whole race one fixed step. Returns the event bitmask. */
export function stepRace(state, playerInput, dt) {
  const events = { value: 0 };
  if (state.bannerT > 0) state.bannerT -= dt;
  state.shake = Math.max(0, state.shake - dt * 2.4);

  if (state.phase === 'countdown') {
    state.countdownT += dt;
    const lightsNow = state.countdownT < 0.7 ? 0 : state.countdownT < 1.5 ? 1 : state.countdownT < 2.3 ? 2 : 3;
    if (lightsNow > state.lights) { state.lights = lightsNow; events.value |= EV_LIGHT; }
    if (playerInput.throttle) state.player.rev = Math.min(100, state.player.rev + dt * 62);
    else state.player.rev = Math.max(0, state.player.rev - dt * 40);
    for (const car of state.cars) {
      if (!car.isPlayer) car.rev = 55 + state.rng() * 45;
    }
    if (state.countdownT >= state.goAt) {
      state.phase = 'race';
      state.time = 0;
      events.value |= EV_GO;
      const rev = state.player.rev;
      if (rev >= 62 && rev <= 96) { state.player.boostT = 0.7; state.revQuality = 'PERFECT LAUNCH'; }
      else if (rev > 96) { state.player.wheelspinT = 0.75; state.revQuality = 'WHEELSPIN'; }
      else state.revQuality = 'LAUNCH';
      setBanner(state, state.revQuality);
      for (const car of state.cars) {
        car.lapStart = 0;
        car.launchDelay = car.isPlayer ? 0 : 0.05 + state.rng() * 0.45;
      }
    }
    updateParticles(state, dt);
    return events.value;
  }

  state.time += dt;
  updateDrafting(state);
  for (const car of state.cars) {
    let input;
    if (car.isPlayer && !state.demo) input = playerInput;
    else input = aiDrive(state, car, dt);
    if (car.launchDelay > 0) {
      car.launchDelay -= dt;
      // Handbrake holds the car on the grid; the brake pedal would reverse it.
      input = { steer: 0, throttle: false, brake: false, handbrake: true, nitro: false };
    }
    if (car.isPlayer && state.player.boostT > 0 && state.time < 1.2) {
      car.vx += Math.cos(car.heading) * 85 * dt;
      car.vy += Math.sin(car.heading) * 85 * dt;
    }
    stepCar(state, car, input, dt, events);
  }
  collideCars(state, events);
  const before = state.playerPosition;
  computePositions(state);
  state.playerPosition = state.player.position;
  if (!state.demo && state.phase === 'race' && state.playerPosition !== before && state.time > 2) {
    events.value |= EV_POSITION;
    if (state.playerPosition < before) setBanner(state, `P${state.playerPosition} — NICE MOVE`);
  }
  if (!state.demo && state.phase === 'race' && state.player.finished) {
    state.phase = 'finished';
    buildResults(state);
    setBanner(state, 'FINISH');
  }
  updateParticles(state, dt);
  return events.value;
}

function updateParticles(state, dt) {
  const list = state.particles;
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const p = list[i];
    p.life -= dt;
    if (p.life <= 0) { list.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - dt * 1.6;
    p.vy *= 1 - dt * 1.6;
  }
}

/** Gap in seconds from the player to the car ahead and behind, for the HUD tower. */
export function playerGaps(state) {
  const order = computePositions(state);
  const idx = order.indexOf(state.player);
  const ahead = idx > 0 ? order[idx - 1] : null;
  const behind = idx < order.length - 1 ? order[idx + 1] : null;
  const toSeconds = (dist) => Math.abs(dist) / 235;
  return {
    order,
    aheadGap: ahead ? toSeconds(ahead.totalDist - state.player.totalDist) : null,
    behindGap: behind ? toSeconds(state.player.totalDist - behind.totalDist) : null,
  };
}
