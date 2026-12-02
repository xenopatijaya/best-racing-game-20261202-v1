// Deterministic screenshot scenes behind ?shot=menu|cover|start|results.
// Each scene plays the real simulation forward with the AI driving the
// player's car, so every frame is a moment a real race actually produced:
// the menu over the live circuit, a mid-race battle at the hairpin, the
// countdown grid, and a finished results table.

import { PLAYER_CARS, STEP } from './config.js';
import { aiDrive, createRace, createRng, stepRace } from './race.js';

const COVER_LIMIT_STEPS = 60 * 95;
const RESULTS_LIMIT_STEPS = 60 * 420;

/** Autopilot input for the player's car during staged scenes. */
function autopilot(state) {
  if (state.phase === 'countdown') {
    return { steer: 0, throttle: state.player.rev < 80, brake: false, handbrake: false, nitro: false };
  }
  const input = aiDrive(state, state.player, STEP);
  if (state.player.drafting && state.player.nitro > 28) input.nitro = true;
  return input;
}

function runSteps(state, steps, stopWhen = null) {
  for (let i = 0; i < steps; i += 1) {
    stepRace(state, autopilot(state), STEP);
    if (stopWhen && stopWhen(state)) break;
  }
}

/**
 * Stage the named scene. Returns the screen to draw plus the race state and
 * menu selection the HUD needs. `tracks` holds the two built circuits.
 */
export function stageShot(name, seed, tracks) {
  const ui = { carIndex: 0, trackIndex: 0, bests: { ember: 22.766 }, muted: false, newBest: false };
  if (name === 'menu') {
    const state = createRace(tracks[0], PLAYER_CARS[0], createRng(seed), true);
    runSteps(state, 60 * 7);
    return { screen: 'title', state, ui };
  }
  if (name === 'start') {
    const state = createRace(tracks[0], PLAYER_CARS[0], createRng(seed), false);
    runSteps(state, 60 * 4, (s) => s.lights >= 3);
    return { screen: 'race', state, ui };
  }
  if (name === 'results') {
    const state = createRace(tracks[0], PLAYER_CARS[0], createRng(seed), false);
    runSteps(state, RESULTS_LIMIT_STEPS, (s) => s.phase === 'finished');
    return { screen: 'results', state, ui };
  }
  // Cover: the fastest, busiest frame on the coastal sweeper — sea in
  // view, rivals alongside, speed and slipstream visible in a still.
  // Pass one scores every step; pass two replays deterministically to
  // the best step, so the frame is one a real race produced.
  const probe = createRace(tracks[0], PLAYER_CARS[0], createRng(seed), false);
  let bestStep = 0;
  let bestScore = -Infinity;
  for (let step = 1; step <= COVER_LIMIT_STEPS; step += 1) {
    stepRace(probe, autopilot(probe), STEP);
    if (probe.phase !== 'race' || probe.player.lap < 2) continue;
    const frac = (((probe.player.totalDist % probe.track.length) + probe.track.length) % probe.track.length) / probe.track.length;
    if (frac < 0.1 || frac > 0.3) continue;
    const nearCars = probe.cars.filter((c) => !c.isPlayer && Math.abs(c.totalDist - probe.player.totalDist) < 150).length;
    const speed = Math.abs(probe.player.forwardSpeed);
    let score = speed + nearCars * 55;
    if (probe.player.drafting) score += 90;
    if (probe.player.boosting) score += 70;
    if (probe.player.drifting) score += 60;
    if (probe.player.position <= 4) score += 40;
    if (score > bestScore) { bestScore = score; bestStep = step; }
  }
  const state = createRace(tracks[0], PLAYER_CARS[0], createRng(seed), false);
  runSteps(state, Math.max(bestStep, 60 * 20));
  return { screen: 'race', state, ui };
}
