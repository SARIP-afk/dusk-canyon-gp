// Race state: cars, arcade physics, AI drivers, laps, checkpoints,
// collisions, particles. One fixed step (1/60 s) advances everything.
import { CAR, RACER_COLORS, RACER_NAMES, RACER_SKILL, STEP, TOTAL_LAPS, TRACK } from './config.js';
import { buildTrack, nearestSample, pointAhead, sampleDistance } from './track.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCar(slot, track, gridIndex) {
  // Grid: two columns behind the start line, player last (slot 0 starts 8th).
  // The right column sits half a row back so no two cars share a progress.
  const row = Math.floor(gridIndex / 2);
  const col = gridIndex % 2;
  const back = 46 + row * 52 + (col === 1 ? 26 : 0);
  const side = col === 0 ? -30 : 30;
  const idx = (track.count - Math.round(back / (track.length / track.count))) % track.count;
  const [cx, cy] = track.samples[idx];
  const h = track.heading[idx];
  const nx = Math.cos(h + Math.PI / 2);
  const ny = Math.sin(h + Math.PI / 2);
  return {
    slot, name: RACER_NAMES[slot], color: RACER_COLORS[slot],
    skill: RACER_SKILL[slot],
    x: cx + nx * side, y: cy + ny * side,
    angle: h, speed: 0, slide: 0, // slide = lateral velocity (drift)
    sample: idx, prevSample: idx, dist: sampleDistance(track, idx),
    // Laps: `lap` counts COMPLETED laps. The first crossing of the start
    // line (from the grid) starts lap 1, it does not complete one.
    lap: 0, hasStarted: false,
    nextCheckpoint: 1, // checkpoints visited in order; 0 = start line
    lapTimes: [], lapStart: 0, bestLap: null,
    totalTime: null, finished: false, finishPlace: null,
    offTrack: false, drifting: false, wobble: 0,
    aiSteer: 0, aiThrottle: 0, progress: 0,
  };
}

export function createWorld(seed) {
  const rand = mulberry32(seed || 1);
  const track = buildTrack();
  // Player is slot 0 but starts at the back of the grid (index 7).
  const gridOrder = [1, 2, 3, 4, 5, 6, 7, 0];
  const cars = gridOrder.map((slot, gi) => makeCar(slot, track, gi));
  const player = cars.find((c) => c.slot === 0);
  // Initial progress: behind the start line, so the grid order reads
  // correctly on the title and countdown screens (player 8th).
  for (const car of cars) car.progress = car.dist - track.length;
  return {
    seed, rand, track, cars, player,
    screen: SCREEN_TITLE,
    raceTime: 0, countdown: 0, countdownShown: 3,
    message: '', messageUntil: 0,
    particles: [],
    finishedCount: 0,
    results: null,
    bestLapEver: null,
    shake: 0,
  };
}

export function resetWorld(world, seed) {
  const fresh = createWorld(seed ?? world.seed);
  Object.keys(fresh).forEach((k) => { world[k] = fresh[k]; });
}

function spawnDust(world, car, n, color) {
  for (let i = 0; i < n; i++) {
    world.particles.push({
      x: car.x - Math.cos(car.angle) * 20 + (world.rand() - 0.5) * 18,
      y: car.y - Math.sin(car.angle) * 20 + (world.rand() - 0.5) * 18,
      vx: (world.rand() - 0.5) * 40, vy: (world.rand() - 0.5) * 40,
      life: 0.5 + world.rand() * 0.4, max: 0.9,
      size: 5 + world.rand() * 8, color,
    });
  }
  if (world.particles.length > 320) world.particles.splice(0, world.particles.length - 320);
}

// One AI driver: steer toward a lookahead point on its racing line,
// brake for tight corners, throttle otherwise. Skill scales top speed.
function aiDrive(world, car, dt) {
  const { track } = world;
  const look = 90 + Math.abs(car.speed) * 0.28;
  const target = pointAhead(track, car.sample, look);
  // Each AI car hugs its own lane offset so the pack spreads out.
  const lane = ((car.slot * 37) % 56) - 28;
  const h = track.heading[car.sample];
  const nx = Math.cos(h + Math.PI / 2);
  const ny = Math.sin(h + Math.PI / 2);
  const tx = target[0] + nx * lane;
  const ty = target[1] + ny * lane;
  const want = Math.atan2(ty - car.y, tx - car.x);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.2));
  // Brake when the corner ahead is sharp or the steering demand is high.
  const ahead2 = pointAhead(track, car.sample, 190);
  let turnAhead = ahead2[2] - h;
  while (turnAhead > Math.PI) turnAhead -= 2 * Math.PI;
  while (turnAhead < -Math.PI) turnAhead += 2 * Math.PI;
  const sharp = Math.abs(turnAhead) > 0.55 || Math.abs(diff) > 0.9;
  const throttle = sharp && car.speed > 260 ? 0 : 1;
  const brake = sharp && car.speed > 300 ? 1 : 0;
  return { steer, throttle, brake, drift: false };
}

// Exported for screenshot staging: the same brain drives the player car
// when a shot needs a believable mid-race frame.
export const autopilot = aiDrive;

function driveCar(world, car, input, dt, isPlayer) {
  const { track } = world;
  const steerInput = input.steer; // -1..1
  const speedAbs = Math.abs(car.speed);
  const dir = car.speed >= 0 ? 1 : -1;
  // Steering authority grows with speed but fades at a standstill.
  const steerAuthority = Math.min(1, speedAbs / 140);
  const drift = isPlayer && input.drift && speedAbs > 200;
  const turnRate = CAR.turnRate * (drift ? 1.45 : 1) * steerAuthority;
  car.angle += steerInput * turnRate * dir * dt;
  car.drifting = drift;
  // Longitudinal force.
  if (input.throttle) car.speed += CAR.accel * dt;
  if (input.brake) {
    car.speed -= (car.speed > 20 ? CAR.brake : CAR.accel * 0.55) * dt;
  }
  if (!input.throttle && !input.brake) car.speed -= Math.sign(car.speed) * 90 * dt;
  if (Math.abs(car.speed) < 4 && !input.throttle && !input.brake) car.speed = 0;
  // Off-track: soft sand drags and caps speed.
  const near = nearestSample(track, car.x, car.y, car.sample);
  car.prevSample = car.sample;
  car.sample = near.index;
  car.dist = sampleDistance(track, near.index);
  car.offTrack = near.dist > TRACK.width / 2;
  const maxSpeed = (car.offTrack ? CAR.offTrackMax : CAR.maxSpeed) * (isPlayer ? 1 : car.skill);
  // Hard cap: throttle (420/s) beats the old soft decay (260/s), so without
  // this the cars accelerate past the cap without limit.
  if (car.speed > maxSpeed) car.speed = Math.max(maxSpeed, car.speed - 1800 * dt);
  if (car.speed < -CAR.reverseMax) car.speed = -CAR.reverseMax;
  // Lateral slide: steering at speed throws the tail out; grip pulls it back.
  const targetSlide = steerInput * speedAbs * 0.22 * (drift ? 2.4 : 1);
  const grip = drift ? CAR.grip * 0.35 : CAR.grip;
  car.slide += (targetSlide - car.slide) * Math.min(1, grip * dt);
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const px = -fy;
  const py = fx;
  car.x += (fx * car.speed + px * car.slide) * dt;
  car.y += (fy * car.speed + py * car.slide) * dt;
  // Walls: the canyon edge pushes the car back toward the centreline
  // (dx, dy point from the car to its nearest track sample) and scrubs speed.
  const near2 = nearestSample(track, car.x, car.y, car.sample);
  const limit = TRACK.width / 2 + 12;
  if (near2.dist > limit) {
    const push = near2.dist - limit;
    const nx = near2.dx / near2.dist;
    const ny = near2.dy / near2.dist;
    car.x += nx * push;
    car.y += ny * push;
    car.speed *= 0.82;
    car.slide *= 0.5;
    if (isPlayer && speedAbs > 240) {
      world.shake = Math.min(10, world.shake + 4);
      spawnDust(world, car, 4, '#c98a4b');
    }
  }
  if (car.offTrack && speedAbs > 120) spawnDust(world, car, 1, '#d8a05e');
  if (car.drifting && speedAbs > 220) spawnDust(world, car, 2, '#e8e0d0');
}

function collideCars(world) {
  const cars = world.cars;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 34;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        // A nudge, not a full stop: bumping costs a little speed, not all of it.
        a.speed *= 0.97;
        b.speed *= 0.97;
        if (a.slot === 0 || b.slot === 0) world.shake = Math.min(8, world.shake + 3);
      }
    }
  }
}

function updateProgress(world) {
  const { track } = world;
  for (const car of world.cars) {
    // Checkpoint anti-cheat: laps only count after every sector in order.
    const prev = car.prevSample ?? car.sample;
    // Crossing the start line: sample index wraps from the end to the start.
    const wrapped = prev > track.count * 0.9 && car.sample < track.count * 0.1;
    if (wrapped && car.nextCheckpoint >= TRACK.checkpoints) {
      if (!car.hasStarted) {
        // First crossing, from the grid: lap 1 starts here.
        car.hasStarted = true;
        car.lapStart = world.raceTime;
      } else {
        car.lap += 1;
        const lapTime = world.raceTime - car.lapStart;
        car.lapStart = world.raceTime;
        car.lapTimes.push(lapTime);
        if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
        if (car.slot === 0) {
          world.message = car.lap >= TOTAL_LAPS ? 'FINISH!'
            : car.lap === TOTAL_LAPS - 1 ? 'FINAL LAP!'
            : `LAP ${car.lap + 1}/${TOTAL_LAPS}`;
          world.messageUntil = world.raceTime + 2;
        }
        if (car.lap >= TOTAL_LAPS && !car.finished) {
          car.finished = true;
          car.totalTime = world.raceTime;
          car.finishPlace = world.finishedCount + 1;
          world.finishedCount += 1;
        }
      }
      car.nextCheckpoint = 1;
    }
    // Sector gates: the next checkpoint is "passed" when the car is near it.
    // (Computed after any crossing above, so a reset nextCheckpoint is used.)
    const cp = track.checkpoints[car.nextCheckpoint % TRACK.checkpoints];
    const cpDist = Math.abs(car.sample - cp);
    const cpNear = Math.min(cpDist, track.count - cpDist);
    if (cpNear < 26 && car.nextCheckpoint < TRACK.checkpoints) car.nextCheckpoint += 1;
    // Race progress: completed laps plus distance along the current lap.
    // Before the first start-line crossing the car is behind the line, so
    // its along-track distance counts negative — the grid order then falls
    // out correctly (front of the grid ahead, player at the back).
    const along = car.hasStarted ? car.dist : car.dist - track.length;
    car.progress = car.lap * track.length + along + (car.finished ? 1e9 : 0);
  }
  // AI cars can finish too: if an AI car is a full lap ahead of the player
  // in progress terms, it crosses the line on its own laps.
  for (const car of world.cars) {
    if (!car.finished && car.hasStarted && car.lap >= TOTAL_LAPS) {
      car.finished = true;
      car.totalTime = world.raceTime;
      car.finishPlace = world.finishedCount + 1;
      world.finishedCount += 1;
    }
  }
}

export function racePosition(world, car) {
  let place = 1;
  for (const other of world.cars) {
    if (other !== car && other.progress > car.progress) place += 1;
  }
  return place;
}

export function stepWorld(world, input, dt) {
  if (world.screen === SCREEN_COUNTDOWN) {
    world.countdown -= dt;
    const shown = Math.ceil(world.countdown);
    world.countdownShown = world.countdown > 0 ? shown : 0;
    if (world.countdown <= 0) {
      world.screen = SCREEN_PLAY;
      world.raceTime = 0;
      for (const car of world.cars) car.lapStart = 0;
      world.message = 'GO!';
      world.messageUntil = 1;
    }
    return;
  }
  if (world.screen !== SCREEN_PLAY) return;
  world.raceTime += dt;
  const p = world.player;
  driveCar(world, p, {
    steer: input.steer,
    throttle: input.throttle,
    brake: input.brake,
    drift: input.drift,
  }, dt, true);
  for (const car of world.cars) {
    if (car.slot === 0) continue;
    const ai = aiDrive(world, car, dt);
    driveCar(world, car, ai, dt, false);
  }
  collideCars(world);
  updateProgress(world);
  // Particles.
  for (let i = world.particles.length - 1; i >= 0; i--) {
    const pt = world.particles[i];
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.size += 14 * dt;
    if (pt.life <= 0) world.particles.splice(i, 1);
  }
  world.shake = Math.max(0, world.shake - 30 * dt);
  // Race over when the player finishes and every AI has either finished
  // or is a lap behind: show results once the player is done.
  if (p.finished && world.screen === SCREEN_PLAY) {
    // Let the AI finish in the background for a fair table.
    const unfinished = world.cars.filter((c) => !c.finished);
    for (const car of unfinished) {
      // Estimate their finish from remaining distance at their best-lap
      // pace (not their speed in this exact corner, which would be unfair).
      const along = car.hasStarted ? car.dist : car.dist - world.track.length;
      const remain = (TOTAL_LAPS - car.lap) * world.track.length - along;
      const pace = car.bestLap ? world.track.length / car.bestLap : Math.max(250, Math.abs(car.speed) || 300);
      car.totalTime = world.raceTime + Math.max(4, remain / pace);
      car.finished = true;
      car.finishPlace = world.finishedCount + 1;
      world.finishedCount += 1;
    }
    const table = [...world.cars].sort((a, b) => (a.finishPlace ?? 99) - (b.finishPlace ?? 99));
    world.results = table.map((c) => ({
      name: c.name, color: c.color, place: c.finishPlace,
      totalTime: c.totalTime, bestLap: c.bestLap,
    }));
    world.screen = SCREEN_RESULTS;
  }
}

export function startRace(world) {
  resetWorld(world, world.seed);
  world.screen = SCREEN_COUNTDOWN;
  world.countdown = 3.6;
  world.countdownShown = 3;
}

export function formatTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t - Math.floor(t)) * 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

export function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}
