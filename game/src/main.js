// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The race moves between five screens:
// title, countdown, play, paused and results.
//
// ?seed=N fixes the track decoration and AI wobble. ?shot=start|corner|
// battle|results (with &seed=N) stages that scene instead of running the
// loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createWorld, resetWorld, startRace, stepWorld } from './world.js';
import {
  ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput,
} from './input.js';
import { createRenderer } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '') || null;
  } catch {
    return null;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts one visit.
  }
}

world.bestLapEver = readBest();

function announce() {
  const p = world.player;
  status.textContent = `Dusk Canyon GP. Lap ${Math.min(p.lap + 1, 3)} of 3. `
    + `Speed ${Math.round(Math.abs(p.speed) * 0.45)} kilometres per hour.`;
}

function runShot(name) {
  stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, world);
  let accumulator = 0;
  let last = performance.now();
  let lastCountdown = 3;

  function frame(now) {
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    accumulator += elapsed;
    const st = input.poll();
    // Edge-triggered actions.
    if (st.pressed.has(ACTION_CONFIRM)) {
      st.pressed.delete(ACTION_CONFIRM);
      audio.unlock();
      if (world.screen === 'title') startRace(world);
      else if (world.screen === 'results') resetWorld(world, world.seed);
    }
    if (st.pressed.has(ACTION_PAUSE)) {
      st.pressed.delete(ACTION_PAUSE);
      if (world.screen === 'play') world.screen = 'paused';
      else if (world.screen === 'paused') world.screen = 'play';
    }
    if (st.pressed.has(ACTION_RESTART)) {
      st.pressed.delete(ACTION_RESTART);
      audio.unlock();
      if (world.screen !== 'title') startRace(world);
    }
    while (accumulator >= STEP) {
      if (world.screen === 'countdown' && world.countdownShown !== lastCountdown) {
        lastCountdown = world.countdownShown;
        audio.beep(world.countdownShown >= 1 ? 660 : 990, 0.14);
      }
      stepWorld(world, st, STEP);
      accumulator -= STEP;
    }
    if (world.screen === 'results' && world.player.bestLap !== null) {
      if (world.bestLapEver === null || world.player.bestLap < world.bestLapEver) {
        world.bestLapEver = world.player.bestLap;
        saveBest(world.bestLapEver);
      }
    }
    audio.update(world.player.speed, world.player.drifting, world.screen === 'play');
    renderer.draw(world);
    announce();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
