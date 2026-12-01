// The game's rules and state, with no drawing and no browser in it: the world, the player,
// the wolves, day and night, gathering, building and eating. step() advances one fixed step
// and returns what happened as bit flags, so the caller can react without the world knowing
// about screens or sound. Nothing here allocates after createWorld returns.
import {
  BUILD,
  DAY_LENGTH,
  FIELD,
  FOOD,
  NIGHT_END,
  NIGHT_START,
  PLAYER,
  RESOURCE,
  SCORE,
  WIN_NIGHTS,
  WOLF,
  WORLD,
} from './config.js';

export const KIND_TREE = 0;
export const KIND_ROCK = 1;
export const KIND_BUSH = 2;
export const KIND_TUFT = 3;
export const KIND_POND = 4;
export const KIND_FLOWER = 5;

export const EVENT_GATHER = 1;
export const EVENT_BUILD = 2;
export const EVENT_EAT = 4;
export const EVENT_HIT = 8;
export const EVENT_WOLF_DOWN = 16;
export const EVENT_OVER = 32;
export const EVENT_WON = 64;
export const EVENT_NIGHT = 128;
export const EVENT_DAWN = 256;
export const EVENT_RAIN = 512;

const TAU = Math.PI * 2;

function dist(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createWorld(random) {
  const player = {
    x: WORLD.width / 2,
    y: WORLD.height / 2,
    radius: PLAYER.radius,
    health: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger,
    faceX: 1,
    faceY: 0,
    swing: 0,
    swingAngle: 0,
    cooldown: 0,
    invulnerable: 0,
    moving: false,
    walkPhase: 0,
  };
  const inventory = { wood: 0, stone: 0, berry: 0, fiber: 0, meat: 0 };
  const resources = [];
  const wolves = [];
  const fires = [];
  const fences = [];
  const particles = [];
  const state = {
    player,
    inventory,
    resources,
    wolves,
    fires,
    fences,
    particles,
    day: 1,
    time: 0.08,
    score: 0,
    gathered: 0,
    built: 0,
    wolvesDown: 0,
    nightsSurvived: 0,
    elapsed: 0,
    won: false,
    over: false,
    overReason: '',
    raining: false,
    rainTimer: 0,
    message: '',
    messageTimer: 0,
    night: false,
    wasNight: false,
  };

  function scatter(kind, count, minGap, margin) {
    let placed = 0;
    let tries = 0;
    while (placed < count && tries < count * 40) {
      tries += 1;
      const x = margin + random() * (WORLD.width - margin * 2);
      const y = margin + random() * (WORLD.height - margin * 2);
      if (dist(x, y, player.x, player.y) < 220) continue;
      let ok = true;
      for (let i = 0; i < resources.length; i += 1) {
        if (dist(x, y, resources[i].x, resources[i].y) < minGap) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      resources.push({
        kind,
        x,
        y,
        hp: kind === KIND_TREE ? RESOURCE.treeChops : kind === KIND_ROCK ? RESOURCE.rockHits : 1,
        maxHp: kind === KIND_TREE ? RESOURCE.treeChops : kind === KIND_ROCK ? RESOURCE.rockHits : 1,
        regrow: 0,
        variant: Math.floor(random() * 3),
        sway: random() * TAU,
      });
      placed += 1;
    }
  }

  function reset() {
    resources.length = 0;
    wolves.length = 0;
    fires.length = 0;
    fences.length = 0;
    particles.length = 0;
    player.x = WORLD.width / 2;
    player.y = WORLD.height / 2;
    player.health = PLAYER.maxHealth;
    player.hunger = PLAYER.maxHunger;
    player.faceX = 1;
    player.faceY = 0;
    player.swing = 0;
    player.cooldown = 0;
    player.invulnerable = 0;
    player.moving = false;
    inventory.wood = 0;
    inventory.stone = 0;
    inventory.berry = 0;
    inventory.fiber = 0;
    inventory.meat = 0;
    state.day = 1;
    state.time = 0.08;
    state.score = 0;
    state.gathered = 0;
    state.built = 0;
    state.wolvesDown = 0;
    state.nightsSurvived = 0;
    state.elapsed = 0;
    state.won = false;
    state.over = false;
    state.overReason = '';
    state.raining = false;
    state.rainTimer = 0;
    state.message = '';
    state.messageTimer = 0;
    state.night = false;
    state.wasNight = false;
    scatter(KIND_TREE, 46, 90, 90);
    scatter(KIND_ROCK, 24, 110, 90);
    scatter(KIND_BUSH, 20, 100, 90);
    scatter(KIND_TUFT, 30, 80, 90);
    scatter(KIND_FLOWER, 40, 60, 60);
    // One pond, placed by hand away from the spawn.
    resources.push({ kind: KIND_POND, x: 420, y: 360, hp: 1, maxHp: 1, regrow: 0, variant: 0, sway: 0 });
    resources.push({ kind: KIND_POND, x: 1980, y: 1240, hp: 1, maxHp: 1, regrow: 0, variant: 1, sway: 0 });
  }

  function say(text, seconds) {
    state.message = text;
    state.messageTimer = seconds || 3;
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      if (particles.length > 120) return;
      const a = random() * TAU;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * speed * (0.4 + random() * 0.8),
        vy: Math.sin(a) * speed * (0.4 + random() * 0.8) - 30,
        life: 0.5 + random() * 0.4,
        maxLife: 0.9,
        color,
        size: 2 + random() * 3,
      });
    }
  }

  function nearestResource(kind, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (let i = 0; i < resources.length; i += 1) {
      const r = resources[i];
      if (kind !== undefined && r.kind !== kind) continue;
      if (r.kind === KIND_POND || r.kind === KIND_FLOWER) continue;
      if (r.kind === KIND_BUSH && r.regrow > 0) continue;
      const d = dist(player.x, player.y, r.x, r.y);
      if (d < bestD) {
        bestD = d;
        best = r;
      }
    }
    return best;
  }

  function nearestFire(maxDist) {
    let best = null;
    let bestD = maxDist;
    for (let i = 0; i < fires.length; i += 1) {
      const d = dist(player.x, player.y, fires[i].x, fires[i].y);
      if (d < bestD) {
        bestD = d;
        best = fires[i];
      }
    }
    return best;
  }

  /** Daylight 0..1: 1 at noon, 0 in deep night. */
  function daylight() {
    const t = state.time;
    if (t < NIGHT_START) return 1 - 0.25 * (t / NIGHT_START);
    if (t < NIGHT_START + 0.08) return 0.75 - 0.75 * ((t - NIGHT_START) / 0.08);
    if (t < NIGHT_END) return 0;
    if (t < NIGHT_END + 0.07) return 0.75 * ((t - NIGHT_END) / 0.07);
    return 0.75 + 0.25 * ((t - NIGHT_END - 0.07) / 0.07);
  }

  function isNight() {
    return state.time >= NIGHT_START && state.time < NIGHT_END;
  }

  function spawnWolves() {
    const count = Math.min(4, 1 + Math.floor(state.day / 2));
    for (let i = 0; i < count; i += 1) {
      const a = random() * TAU;
      const d = 520 + random() * 180;
      wolves.push({
        x: clamp(player.x + Math.cos(a) * d, 60, WORLD.width - 60),
        y: clamp(player.y + Math.sin(a) * d, 60, WORLD.height - 60),
        health: WOLF.health,
        bite: 0,
        blocked: 0,
        phase: random() * TAU,
        targetFence: null,
      });
    }
  }

  function attack() {
    if (player.cooldown > 0) return 0;
    player.cooldown = PLAYER.attackCooldown;
    player.swing = 0.28;
    player.swingAngle = Math.atan2(player.faceY, player.faceX);
    const ax = player.x + player.faceX * 34;
    const ay = player.y + player.faceY * 34;
    let events = 0;
    // Wolves first: the swing hits the nearest wolf in range and arc.
    let wolf = null;
    let wolfD = PLAYER.attackRange + 20;
    for (let i = 0; i < wolves.length; i += 1) {
      const w = wolves[i];
      const d = dist(ax, ay, w.x, w.y);
      if (d < wolfD) {
        wolfD = d;
        wolf = w;
      }
    }
    if (wolf) {
      wolf.health -= PLAYER.attackDamage;
      burst(wolf.x, wolf.y, '#ff6b5e', 8, 120);
      if (wolf.health <= 0) {
        wolves.splice(wolves.indexOf(wolf), 1);
        state.wolvesDown += 1;
        state.score += SCORE.wolf;
        inventory.meat += 1;
        state.gathered += 1;
        burst(wolf.x, wolf.y, '#c98f5f', 10, 90);
        say('Wolf down! +1 meat.');
        events |= EVENT_WOLF_DOWN;
      }
      return events;
    }
    // Then trees and rocks.
    let res = null;
    let resD = PLAYER.attackRange + 26;
    for (let i = 0; i < resources.length; i += 1) {
      const r = resources[i];
      if (r.kind !== KIND_TREE && r.kind !== KIND_ROCK) continue;
      const d = dist(ax, ay, r.x, r.y);
      if (d < resD) {
        resD = d;
        res = r;
      }
    }
    if (res) {
      res.hp -= 1;
      burst(res.x, res.y - 20, res.kind === KIND_TREE ? '#7fb069' : '#b9bec6', 7, 110);
      if (res.hp <= 0) {
        if (res.kind === KIND_TREE) {
          inventory.wood += RESOURCE.woodPerChop + RESOURCE.woodBonus;
          say(`Tree felled! +${RESOURCE.woodPerChop + RESOURCE.woodBonus} wood.`);
        } else {
          inventory.stone += RESOURCE.stonePerHit + RESOURCE.stoneBonus;
          say(`Rock broken! +${RESOURCE.stonePerHit + RESOURCE.stoneBonus} stone.`);
        }
        state.gathered += RESOURCE.woodPerChop + RESOURCE.woodBonus;
        state.score += SCORE.gather;
        burst(res.x, res.y - 10, '#e8d8a8', 12, 150);
        resources.splice(resources.indexOf(res), 1);
      } else if (res.kind === KIND_TREE) {
        inventory.wood += RESOURCE.woodPerChop;
        state.gathered += RESOURCE.woodPerChop;
        state.score += SCORE.gather;
      } else {
        inventory.stone += RESOURCE.stonePerHit;
        state.gathered += RESOURCE.stonePerHit;
        state.score += SCORE.gather;
      }
      events |= EVENT_GATHER;
    }
    return events;
  }

  function gather() {
    const bush = nearestResource(KIND_BUSH, PLAYER.gatherRange);
    if (bush) {
      inventory.berry += RESOURCE.berriesPerBush;
      state.gathered += RESOURCE.berriesPerBush;
      state.score += SCORE.gather;
      bush.regrow = RESOURCE.bushRegrow;
      burst(bush.x, bush.y - 10, '#e56b8c', 9, 90);
      say(`Picked ${RESOURCE.berriesPerBush} emberberries. Press F to eat one.`);
      return EVENT_GATHER;
    }
    const tuft = nearestResource(KIND_TUFT, PLAYER.gatherRange);
    if (tuft) {
      inventory.fiber += RESOURCE.fiberPerTuft;
      state.gathered += RESOURCE.fiberPerTuft;
      state.score += SCORE.gather;
      burst(tuft.x, tuft.y - 6, '#cdd77a', 8, 90);
      resources.splice(resources.indexOf(tuft), 1);
      say(`Gathered ${RESOURCE.fiberPerTuft} dry fiber.`);
      return EVENT_GATHER;
    }
    const fire = nearestFire(90);
    if (fire && inventory.wood > 0) {
      inventory.wood -= 1;
      fire.fuel += BUILD.campfireRefuel;
      say('Fed the fire. +30s of light and warmth.');
      return EVENT_GATHER;
    }
    return 0;
  }

  function eat() {
    if (inventory.berry > 0) {
      inventory.berry -= 1;
      player.hunger = Math.min(PLAYER.maxHunger, player.hunger + FOOD.berryHunger);
      burst(player.x, player.y - 10, '#e56b8c', 6, 70);
      say('Ate an emberberry. +25 food.');
      return EVENT_EAT;
    }
    if (inventory.meat > 0) {
      inventory.meat -= 1;
      player.hunger = Math.min(PLAYER.maxHunger, player.hunger + FOOD.meatHunger);
      player.health = Math.min(PLAYER.maxHealth, player.health + FOOD.meatHealth);
      burst(player.x, player.y - 10, '#c98f5f', 6, 70);
      say('Ate wolf meat. +35 food, +8 health.');
      return EVENT_EAT;
    }
    say('Nothing to eat — pick berries (E) near a bush.');
    return 0;
  }

  function buildCampfire() {
    if (inventory.wood < BUILD.campfireWood || inventory.stone < BUILD.campfireStone) {
      say(`Campfire needs ${BUILD.campfireWood} wood + ${BUILD.campfireStone} stone. You have ${inventory.wood} wood, ${inventory.stone} stone.`);
      return 0;
    }
    inventory.wood -= BUILD.campfireWood;
    inventory.stone -= BUILD.campfireStone;
    fires.push({ x: player.x + player.faceX * 46, y: player.y + player.faceY * 46, fuel: BUILD.campfireFuel });
    state.built += 1;
    state.score += SCORE.build;
    burst(player.x + player.faceX * 46, player.y + player.faceY * 46, '#ffb347', 14, 130);
    say('Campfire built! Its light keeps wolves back and warms you.');
    return EVENT_BUILD;
  }

  function buildFence() {
    if (inventory.wood < BUILD.fenceWood) {
      say(`A spike fence needs ${BUILD.fenceWood} wood. You have ${inventory.wood}.`);
      return 0;
    }
    inventory.wood -= BUILD.fenceWood;
    fences.push({ x: player.x + player.faceX * 44, y: player.y + player.faceY * 44, hp: BUILD.fenceHealth });
    state.built += 1;
    state.score += SCORE.build;
    burst(player.x + player.faceX * 44, player.y + player.faceY * 44, '#a8874f', 10, 100);
    say('Spike fence raised! Wolves cannot pass it.');
    return EVENT_BUILD;
  }

  function stepWolves(dt) {
    for (let i = wolves.length - 1; i >= 0; i -= 1) {
      const w = wolves[i];
      w.phase += dt;
      const d = dist(w.x, w.y, player.x, player.y);
      if (d > WOLF.leash) {
        wolves.splice(i, 1);
        continue;
      }
      if (w.bite > 0) w.bite -= dt;
      // Keep out of campfire light.
      let keepOut = false;
      for (let f = 0; f < fires.length; f += 1) {
        if (fires[f].fuel > 0 && dist(w.x, w.y, fires[f].x, fires[f].y) < WOLF.fireKeepOut) {
          keepOut = true;
          break;
        }
      }
      let tx = player.x;
      let ty = player.y;
      if (keepOut) {
        // Circle the fire at a wary distance instead of charging in.
        const fx = fires[0].x;
        const fy = fires[0].y;
        const a = Math.atan2(w.y - fy, w.x - fx) + dt * 0.4;
        tx = fx + Math.cos(a) * (WOLF.fireKeepOut + 20);
        ty = fy + Math.sin(a) * (WOLF.fireKeepOut + 20);
      }
      let mx = tx - w.x;
      let my = ty - w.y;
      const len = Math.sqrt(mx * mx + my * my) || 1;
      mx /= len;
      my /= len;
      const speed = state.night ? WOLF.speedNight : WOLF.speed;
      // A spike fence in the way: stop and chew on it.
      let blockedBy = null;
      for (let f = 0; f < fences.length; f += 1) {
        const fe = fences[f];
        if (dist(w.x + mx * 22, w.y + my * 22, fe.x, fe.y) < 34) {
          blockedBy = fe;
          break;
        }
      }
      if (blockedBy) {
        w.blocked += dt;
        if (w.blocked > 1.2) {
          w.blocked = 0;
          blockedBy.hp -= 10;
          burst(blockedBy.x, blockedBy.y, '#a8874f', 5, 80);
          if (blockedBy.hp <= 0) fences.splice(fences.indexOf(blockedBy), 1);
        }
      } else {
        w.blocked = 0;
        w.x += mx * speed * dt;
        w.y += my * speed * dt;
      }
      w.x = clamp(w.x, 30, WORLD.width - 30);
      w.y = clamp(w.y, 30, WORLD.height - 30);
      if (d < player.radius + WOLF.radius + 4 && w.bite <= 0 && player.invulnerable <= 0) {
        w.bite = WOLF.biteCooldown;
        player.health -= WOLF.biteDamage;
        player.invulnerable = PLAYER.invulnerable;
        const ka = Math.atan2(player.y - w.y, player.x - w.x);
        player.x = clamp(player.x + Math.cos(ka) * 26, 30, WORLD.width - 30);
        player.y = clamp(player.y + Math.sin(ka) * 26, 30, WORLD.height - 30);
        burst(player.x, player.y, '#ff6b5e', 10, 140);
        say('A wolf bit you! -12 health. Fight back with the mouse, or get to your fire.');
      }
    }
  }

  /**
   * One fixed step. `move` is {x, y} in -1..1, `aim` is the world point the mouse points at,
   * `acts` is a bitmask of one-shot actions (see input.js). Returns event flags.
   */
  function step(dt, move, aim, acts) {
    let events = 0;
    if (state.over || state.won) return events;
    state.elapsed += dt;

    // --- clock and day/night ---
    const prevTime = state.time;
    state.time += dt / DAY_LENGTH;
    if (state.time >= 1) {
      state.time -= 1;
      state.day += 1;
      state.score += SCORE.day;
      if (state.day - 1 >= WIN_NIGHTS && !state.won) {
        state.won = true;
        state.score += SCORE.night * WIN_NIGHTS;
        return EVENT_WON;
      }
    }
    state.night = isNight();
    if (state.night && !state.wasNight) {
      events |= EVENT_NIGHT;
      spawnWolves();
      say(`Night ${state.day} falls. Wolves are out — stay near your fire!`, 4);
    }
    if (!state.night && state.wasNight) {
      events |= EVENT_DAWN;
      state.nightsSurvived += 1;
      state.score += SCORE.night;
      wolves.length = 0;
      say(`Dawn of day ${state.day}. You survived the night! +${SCORE.night} score.`, 4);
    }
    state.wasNight = state.night;

    // --- rain: an occasional daytime shower from day 2 on ---
    if (!state.raining && state.day >= 2 && !state.night && random() < dt * 0.004) {
      state.raining = true;
      state.rainTimer = 12 + random() * 10;
      events |= EVENT_RAIN;
      say('Rain rolls in. The fire burns lower in the wet.', 3);
    }
    if (state.raining) {
      state.rainTimer -= dt;
      if (state.rainTimer <= 0) state.raining = false;
    }

    // --- hunger and health ---
    player.hunger = Math.max(0, player.hunger - PLAYER.hungerDrain * dt);
    if (player.hunger <= 0) {
      player.health -= PLAYER.starveDamage * dt;
      if (Math.floor(state.elapsed * 2) !== Math.floor((state.elapsed - dt) * 2)) {
        say('You are starving! Eat berries (F) or meat.');
      }
    }
    let nearWarmFire = false;
    for (let i = 0; i < fires.length; i += 1) {
      if (fires[i].fuel > 0 && dist(player.x, player.y, fires[i].x, fires[i].y) < BUILD.campfireHealRadius) {
        nearWarmFire = true;
        break;
      }
    }
    if (nearWarmFire && player.hunger > 0 && player.health < PLAYER.maxHealth) {
      player.health = Math.min(PLAYER.maxHealth, player.health + PLAYER.warmRegen * dt);
    }
    if (player.health <= 0) {
      player.health = 0;
      state.over = true;
      state.overReason = player.hunger <= 0 ? 'starved' : 'slain by wolves';
      return EVENT_OVER;
    }

    // --- fires burn down (faster in rain) ---
    for (let i = fires.length - 1; i >= 0; i -= 1) {
      if (fires[i].fuel > 0) {
        fires[i].fuel -= dt * (state.raining ? 1.6 : 1);
        if (fires[i].fuel <= 0) say('Your campfire has gone out. Feed it wood (E) or build another (B).', 3);
      }
    }
    // --- bushes regrow ---
    for (let i = 0; i < resources.length; i += 1) {
      const r = resources[i];
      if (r.kind === KIND_BUSH && r.regrow > 0) r.regrow -= dt;
    }

    // --- movement ---
    const len = Math.sqrt(move.x * move.x + move.y * move.y) || 1;
    const nx = move.x / len;
    const ny = move.y / len;
    const moving = move.x !== 0 || move.y !== 0;
    player.moving = moving;
    if (moving) {
      player.x = clamp(player.x + nx * PLAYER.speed * dt, 30, WORLD.width - 30);
      player.y = clamp(player.y + ny * PLAYER.speed * dt, 30, WORLD.height - 30);
      player.walkPhase += dt * 11;
    }
    if (aim) {
      const dx = aim.x - player.x;
      const dy = aim.y - player.y;
      const al = Math.sqrt(dx * dx + dy * dy);
      if (al > 4) {
        player.faceX = dx / al;
        player.faceY = dy / al;
      }
    }
    if (player.cooldown > 0) player.cooldown -= dt;
    if (player.swing > 0) player.swing -= dt;
    if (player.invulnerable > 0) player.invulnerable -= dt;

    // --- one-shot actions ---
    if (acts & 1) events |= attack();
    if (acts & 2) events |= gather();
    if (acts & 4) events |= eat();
    if (acts & 8) events |= buildCampfire();
    if (acts & 16) events |= buildFence();

    stepWolves(dt);

    if (player.health <= 0) {
      player.health = 0;
      state.over = true;
      state.overReason = 'slain by wolves';
      return events | EVENT_OVER;
    }

    // --- particles ---
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 160 * dt;
    }
    if (state.messageTimer > 0) state.messageTimer -= dt;
    return events;
  }

  reset();

  return {
    state,
    reset,
    step,
    daylight,
    isNight,
    nearestResource,
    attack,
    gather,
    eat,
    buildCampfire,
    buildFence,
    say,
  };
}

// Objective line for the HUD, from the phase the player is in.
export function objective(state) {
  if (state.day === 1 && state.built === 0) return 'Day 1 — Chop trees & rocks, pick berries, then build a campfire (B) before nightfall';
  if (state.night) return `Night ${state.day} — Stay in the firelight. Wolves hunt in the dark`;
  if (state.built === 0) return `Day ${state.day} — Build a campfire (B) before nightfall`;
  if (state.inventory.berry === 0 && state.player.hunger < 55) return `Day ${state.day} — You are hungry. Pick emberberries (E) and eat them (F)`;
  return `Day ${state.day} — Gather, build, and survive the night`;
}
