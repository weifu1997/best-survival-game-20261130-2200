// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between five screens: title, play, paused, game over and won.
//
// ?seed=N fixes the world. ?shot=start|play|night|end (with &seed=N) stages that scene instead
// of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BUILD, EVENT_DAWN, EVENT_EAT, EVENT_GATHER, EVENT_NIGHT, EVENT_OVER, EVENT_WOLF_DOWN, EVENT_WON } from './world.js';
import {
  ACT_ATTACK,
  ACT_BUILD_FENCE,
  ACT_BUILD_FIRE,
  ACT_CONFIRM,
  ACT_EAT,
  ACT_GATHER,
  ACT_PAUSE,
  createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, world.daylight());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let prevHealth = world.state.player.health;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset();
    prevHealth = world.state.player.health;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Gather by day, survive the night.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.nightsSurvived > best) {
      best = world.state.nightsSurvived;
      saveBest(best);
    }
    announce(`Game over. Survived ${world.state.nightsSurvived} nights. Score ${world.state.score}.`);
  }

  function winGame() {
    screen = SCREEN_WON;
    if (world.state.nightsSurvived > best) {
      best = world.state.nightsSurvived;
      saveBest(best);
    }
    announce(`You survived ${world.state.nightsSurvived} nights! Score ${world.state.score}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACT_CONFIRM) audio.unlock();
    if (actions & ACT_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACT_CONFIRM && screen === SCREEN_WON) {
      world.state.won = false;
      screen = SCREEN_PLAY;
      announce('Playing on. The vale is yours.');
    } else if (actions & ACT_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACT_PAUSE | ACT_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // The title screen's backdrop: the world idles, nothing can hurt the player yet.
      world.step(STEP, { x: 0, y: 0 }, null, 0);
      world.state.player.health = 100;
      world.state.player.hunger = 100;
      return;
    }
    const actions = input.takeActions();
    const acts = (actions & ACT_ATTACK ? 1 : 0)
      | (actions & ACT_GATHER ? 2 : 0)
      | (actions & ACT_EAT ? 4 : 0)
      | (actions & ACT_BUILD_FIRE ? 8 : 0)
      | (actions & ACT_BUILD_FENCE ? 16 : 0);
    const mouse = input.mouse();
    const aim = renderer.fieldToWorld(mouse.x, mouse.y);
    const events = world.step(STEP, input.move(), aim, acts);
    if (events & EVENT_GATHER) audio.chop();
    if (events & EVENT_BUILD) audio.build();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_WOLF_DOWN) audio.wolfDown();
    if (events & EVENT_NIGHT) audio.night();
    if (events & EVENT_DAWN) audio.dawn();
    if (world.state.player.health < prevHealth) audio.hurt();
    prevHealth = world.state.player.health;
    if (events & EVENT_WON) winGame();
    else if (events & EVENT_OVER) endGame();
    else if (world.state.over) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, world.daylight());
  }

  // Leaving the tab pauses a running game rather than letting wolves hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Vale. Press Space or click to start.');
  requestAnimationFrame(frame);
  // Debug handle for playtests: read-only access to the live world.
  window.__emberVale = { world };
}

if (shot) runShot(shot);
else runGame();
