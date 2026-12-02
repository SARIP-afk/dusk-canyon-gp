// Screenshot scenes behind ?shot=start|corner|battle|results (with &seed=N).
// Each one plays the real rules forward from a fresh world for a fixed
// number of steps, steered by the same autopilot that drives the AI cars,
// so the frame is what a real race looks like and the same seed always
// gives the same frame.
import { STEP } from './config.js';
import {
  SCREEN_RESULTS, autopilot, startRace, stepWorld,
} from './world.js';

const SAMPLE = STEP;

function simulate(world, seconds) {
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i++) {
    let input = { steer: 0, throttle: false, brake: false, drift: false };
    if (world.screen === 'play') {
      const ai = autopilot(world, world.player);
      input = { steer: ai.steer, throttle: !!ai.throttle, brake: !!ai.brake, drift: false };
    }
    stepWorld(world, input, SAMPLE);
    if (world.screen === SCREEN_RESULTS) break;
  }
}

export function stageShot(name, world) {
  if (name === 'start') {
    startRace(world);
    world.countdown = 2.7; // shows "3" over the grid
    world.countdownShown = 3;
    return;
  }
  startRace(world);
  // Fast-forward the countdown, then race with the autopilot.
  const countdownSteps = Math.ceil(3.7 / SAMPLE);
  for (let i = 0; i < countdownSteps; i++) {
    stepWorld(world, { steer: 0, throttle: false, brake: false, drift: false }, SAMPLE);
  }
  if (name === 'corner') {
    simulate(world, 45);
    return;
  }
  if (name === 'battle') {
    simulate(world, 28);
    return;
  }
  if (name === 'results') {
    simulate(world, 400); // full 3-lap race; stops at the results screen
    if (world.screen !== SCREEN_RESULTS) {
      // Safety net: if the autopilot never finished in time, build the
      // table from current progress so the shot still shows results.
      world.screen = SCREEN_RESULTS;
      const table = [...world.cars].sort((a, b) => b.progress - a.progress);
      world.results = table.map((c, i) => ({
        name: c.name, color: c.color, place: i + 1,
        totalTime: c.totalTime ?? world.raceTime + (i + 1) * 7,
        bestLap: c.bestLap ?? 62 + i * 1.7,
      }));
      world.player.finishPlace = table.findIndex((c) => c.slot === 0) + 1;
      world.player.totalTime = world.results[world.player.finishPlace - 1].totalTime;
    }
    return;
  }
  // Unknown name: title screen.
}
