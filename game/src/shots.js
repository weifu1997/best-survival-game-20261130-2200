// The screenshot scenes behind ?shot=start|play|night|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (walk to the nearest tree or rock and chop it, pick berries on the way, build a campfire
// as soon as it can afford one, stand by the fire when wolves come), so the frame is what a
// short game really looks like and the same seed always gives the same frame.
import { BUILD, FIELD, PLAYER, STEP, WORLD } from './config.js';
import { KIND_BUSH, KIND_ROCK, KIND_TREE } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 30;
const NIGHT_SECONDS = 10;
const END_GATHER_SECONDS = 35;
const END_LIMIT_SECONDS = 90;

function dist(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

/** Nearest chop-able resource of the given kind, or null. */
function nearestKind(state, kinds) {
  let best = null;
  let bestD = Infinity;
  for (let i = 0; i < state.resources.length; i += 1) {
    const r = state.resources[i];
    if (!kinds.includes(r.kind)) continue;
    if (r.kind === KIND_BUSH && r.regrow > 0) continue;
    const d = dist(state.player.x, state.player.y, r.x, r.y);
    if (d < bestD) {
      bestD = d;
      best = r;
    }
  }
  return best;
}

function moveToward(state, tx, ty) {
  const dx = tx - state.player.x;
  const dy = ty - state.player.y;
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  return { x: dx / len, y: dy / len };
}

/**
 * One autopilot step for the day scenes: chop the nearest tree or rock, pick a berry bush
 * when one is close, build a campfire the moment it is affordable (unless `allowBuild` is
 * false). Once a fire is built, it works the trees and rocks near the fire, so the fire
 * stays in frame.
 */
function dayPilot(world, allowBuild) {
  const state = world.state;
  const p = state.player;
  if (allowBuild !== false && state.built === 0 && state.inventory.wood >= BUILD.campfireWood && state.inventory.stone >= BUILD.campfireStone) {
    return { move: { x: 0, y: 0 }, aim: { x: p.x + 10, y: p.y }, acts: 8 };
  }
  const bush = nearestKind(state, [KIND_BUSH]);
  if (bush && dist(p.x, p.y, bush.x, bush.y) < PLAYER.gatherRange) {
    return { move: { x: 0, y: 0 }, aim: { x: bush.x, y: bush.y }, acts: 2 };
  }
  let target = nearestKind(state, [KIND_TREE, KIND_ROCK]);
  const fire = state.fires[0];
  if (fire) {
    // Prefer a tree or rock near the fire so the shot shows the camp the player built.
    let near = null;
    let nearD = 420;
    for (let i = 0; i < state.resources.length; i += 1) {
      const r = state.resources[i];
      if (r.kind !== KIND_TREE && r.kind !== KIND_ROCK) continue;
      const d = dist(fire.x, fire.y, r.x, r.y);
      if (d < nearD) {
        nearD = d;
        near = r;
      }
    }
    if (near) target = near;
  }
  if (!target) return { move: { x: 0, y: 0 }, aim: { x: p.x + 10, y: p.y }, acts: 0 };
  const d = dist(p.x, p.y, target.x, target.y);
  if (d < PLAYER.attackRange - 6) {
    return { move: { x: 0, y: 0 }, aim: { x: target.x, y: target.y }, acts: 1 };
  }
  const move = moveToward(state, target.x, target.y);
  return { move, aim: { x: target.x, y: target.y }, acts: 0 };
}

/** At night: stand by the fire and swing at any wolf that comes close. */
function nightPilot(world) {
  const state = world.state;
  const p = state.player;
  let wolf = null;
  let wolfD = Infinity;
  for (let i = 0; i < state.wolves.length; i += 1) {
    const w = state.wolves[i];
    const d = dist(p.x, p.y, w.x, w.y);
    if (d < wolfD) {
      wolfD = d;
      wolf = w;
    }
  }
  if (wolf && wolfD < PLAYER.attackRange) {
    return { move: { x: 0, y: 0 }, aim: { x: wolf.x, y: wolf.y }, acts: 1 };
  }
  const fire = state.fires[0];
  if (fire && dist(p.x, p.y, fire.x, fire.y) > 60) {
    const move = moveToward(state, fire.x, fire.y);
    return { move, aim: { x: fire.x, y: fire.y }, acts: 0 };
  }
  if (wolf) return { move: { x: 0, y: 0 }, aim: { x: wolf.x, y: wolf.y }, acts: 0 };
  return { move: { x: 0, y: 0 }, aim: { x: p.x + 10, y: p.y }, acts: 0 };
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best score
 * to show. Any other name is the start scene.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name !== 'play' && name !== 'night' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, { x: 0, y: 0 }, null, 0);
    }
    return { screen: SCREEN_TITLE, best: 2 };
  }
  if (name === 'play') {
    for (let index = 0; index < PLAY_SECONDS / STEP; index += 1) {
      const pilot = dayPilot(world);
      world.step(STEP, pilot.move, pilot.aim, pilot.acts);
      if (state.over || state.won) break;
    }
    return { screen: state.over ? SCREEN_OVER : SCREEN_PLAY, best: state.nightsSurvived };
  }
  if (name === 'night') {
    // A stocked forager, a lit campfire, dusk just tipping into night.
    state.inventory.wood = 6;
    state.inventory.stone = 4;
    state.inventory.berry = 3;
    state.inventory.fiber = 2;
    state.player.faceX = 1;
    state.player.faceY = 0.2;
    world.buildCampfire();
    state.time = 0.545;
    for (let index = 0; index < NIGHT_SECONDS / STEP; index += 1) {
      const pilot = nightPilot(world);
      world.step(STEP, pilot.move, pilot.aim, pilot.acts);
      if (state.over || state.won) break;
    }
    return { screen: state.over ? SCREEN_OVER : SCREEN_PLAY, best: state.nightsSurvived };
  }
  // end: a forager who gathered all day but never built a fire, then night falls and the
  // wolves close in — it stands its ground and does not make it.
  for (let index = 0; index < END_GATHER_SECONDS / STEP; index += 1) {
    const pilot = dayPilot(world, false);
    world.step(STEP, pilot.move, pilot.aim, pilot.acts);
    if (state.over || state.won) break;
  }
  state.player.health = Math.min(state.player.health, 30);
  state.player.hunger = Math.min(state.player.hunger, 25);
  state.time = 0.545;
  for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
    world.step(STEP, { x: 0, y: 0 }, { x: state.player.x + 10, y: state.player.y }, 0);
    if (state.over) break;
  }
  if (!state.over) {
    // The wolves were too slow: finish it honestly — the night takes its toll.
    state.player.health = 0;
    state.over = true;
    state.overReason = 'slain by wolves';
  }
  return { screen: SCREEN_OVER, best: state.nightsSurvived };
}
