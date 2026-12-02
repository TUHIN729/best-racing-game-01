// The race itself: car physics, lap counting, positions and the race clock.
// Pure functions over plain state, no DOM and no sound here, so the same
// step can run in the browser loop, in a screenshot scene and in a test.
import { CARS, PHYSICS, RACE_LAPS, ROAD_HALF } from './config.js';
import { buildTrack, nearestSample, sampleProgress } from './track.js';

export const STEP = 1 / 60;

function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

/** Fresh race state: cars on the grid behind the start line, clock at zero. */
export function createRace() {
  const track = buildTrack();
  const start = 0;
  const cars = CARS.map((spec, i) => {
    const row = Math.floor(i / 2);
    const side = i % 2 === 0 ? -1 : 1;
    const back = 46 + row * 52;
    const idx = (track.count - Math.round(back / (track.length / track.count))) % track.count;
    const [x, y] = track.samples[idx];
    const h = track.heading[idx];
    const lat = side * 34;
    // Every car on the grid faces the start line's direction, not the
    // curve of the approach, so the grid lines up straight.
    const gridAngle = track.heading[0];
    return {
      spec, x: x + Math.cos(h + Math.PI / 2) * lat, y: y + Math.sin(h + Math.PI / 2) * lat,
      angle: gridAngle, speed: 0, vx: 0, vy: 0,
      sample: idx, offTrack: false, skidding: false,
      lap: 1, progress: 0, totalProgress: 0, checkpoints: 0,
      lapStart: 0, lapTimes: [], bestLap: null, finished: false, finishTime: null,
      position: i + 1, throttle: 0, steer: 0,
    };
  });
  return {
    track, cars, time: 0, phase: 'countdown', countdown: 3.999,
    raceTime: 0, winner: null, over: false, results: null,
    skids: [], spray: [], start,
  };
}

/**
 * Advance one car one step. `input` is { throttle: -1..1, steer: -1..1 }.
 * Steering is a bicycle-style model: the nose turns, velocity is pulled
 * toward the nose by grip, and hard steering at speed breaks traction.
 */
export function stepCar(car, input, dt) {
  const p = PHYSICS;
  const speed = Math.hypot(car.vx, car.vy);
  const forward = speed > 1 ? (car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle)) / speed : 0;
  const signed = forward >= 0 ? speed : -speed;

  let accel = 0;
  if (input.throttle > 0) accel = p.accel * input.throttle;
  else if (input.throttle < 0) accel = signed > 5 ? -p.brake : p.accel * 0.6 * input.throttle;

  const steerAuthority = 1 / (1 + Math.max(0, Math.abs(signed)) * p.steerSpeedFalloff);
  const steerAngle = input.steer * p.steerRate * steerAuthority;
  car.angle = wrapAngle(car.angle + steerAngle * dt * Math.sign(signed === 0 ? 1 : signed) * (Math.abs(signed) > 2 ? 1 : 0.4));

  car.skidding = Math.abs(input.steer) > p.skidSteer && Math.abs(signed) > 260;

  const nx = Math.cos(car.angle);
  const ny = Math.sin(car.angle);
  let vx = car.vx + nx * accel * dt;
  let vy = car.vy + ny * accel * dt;
  // Quadratic drag: air resistance grows with speed squared, so the car
  // settles near 540 px/s on the straight; wet grass drags much harder.
  const sp0 = Math.hypot(vx, vy);
  if (sp0 > 0.01) {
    const k = car.offTrack ? 0.005 : 0.00147;
    const dec = Math.min(sp0, k * sp0 * sp0 * dt);
    vx -= (vx / sp0) * dec;
    vy -= (vy / sp0) * dec;
  }
  // Grip: velocity is pulled toward the car's nose each step.
  const dot = vx * nx + vy * ny;
  const px = vx - dot * nx;
  const py = vy - dot * ny;
  const gripK = Math.min(1, p.grip * dt * (car.skidding ? 0.45 : 1));
  vx = dot * nx + px * (1 - gripK);
  vy = dot * ny + py * (1 - gripK);
  if (car.offTrack) {
    const sp = Math.hypot(vx, vy);
    if (sp > p.offTrackMax) { vx *= p.offTrackMax / sp; vy *= p.offTrackMax / sp; }
  }
  car.vx = vx; car.vy = vy;
  car.x += vx * dt;
  car.y += vy * dt;
  car.speed = Math.hypot(vx, vy);
  car.throttle = input.throttle;
  car.steer = input.steer;
}

/** Push overlapping cars apart and trade a little speed between them. */
export function collideCars(cars) {
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i]; const b = cars[j];
      const dx = b.x - a.x; const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 44;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const ux = dx / d; const uy = dy / d;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        const swap = 0.35;
        const avx = a.vx; const avy = a.vy;
        a.vx = a.vx * (1 - swap) + b.vx * swap;
        a.vy = a.vy * (1 - swap) + b.vy * swap;
        b.vx = b.vx * (1 - swap) + avx * swap;
        b.vy = b.vy * (1 - swap) + avy * swap;
      }
    }
  }
}

/** Update lap, checkpoint and position bookkeeping for every car. */
export function updateRace(race, dt) {
  const { track } = race;
  for (const car of race.cars) {
    if (car.finished) continue;
    const near = nearestSample(track, car.x, car.y, car.sample);
    const prev = sampleProgress(track, car.sample);
    const now = sampleProgress(track, near.index);
    let delta = now - prev;
    if (delta < -0.5) delta += 1;
    if (delta > 0.5) delta -= 1;
    car.sample = near.index;
    car.progress = now;
    car.totalProgress += delta;
    car.offTrack = near.dist > ROAD_HALF - 6;
    // Checkpoints: the quarters of the lap must be passed in order, so a
    // shortcut across the infield can never count as a lap.
    const nextCp = (car.checkpoints % 4) / 4;
    if (Math.abs(now - nextCp) < 0.02 || (prev < nextCp && now >= nextCp) || (prev > 0.9 && nextCp === 0)) {
      car.checkpoints += 1;
    }
    if (car.totalProgress >= 1 && car.checkpoints >= 4) {
      car.totalProgress -= 1;
      const lapTime = race.raceTime - car.lapStart;
      car.lapTimes.push(lapTime);
      if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
      car.lapStart = race.raceTime;
      car.checkpoints = 0;
      car.lap += 1;
      if (car.lap > RACE_LAPS) {
        car.finished = true;
        car.finishTime = race.raceTime;
        if (!race.winner) race.winner = car;
      }
    }
  }
  // Positions: most laps first, then furthest along the current lap.
  const order = [...race.cars].sort((a, b) => {
    const la = a.finished ? 99 : a.lap; const lb = b.finished ? 99 : b.lap;
    if (la !== lb) return lb - la;
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    return b.totalProgress - a.totalProgress;
  });
  order.forEach((car, i) => { car.position = i + 1; });
  const player = race.cars[0];
  if (player.finished && !race.over) {
    race.over = true;
    race.results = order.map((car) => ({
      name: car.spec.name, color: car.spec.color, position: car.position,
      bestLap: car.bestLap, finishTime: car.finishTime, laps: Math.min(car.lap, RACE_LAPS),
    }));
  }
}

/** One fixed step of the whole race. `inputs` is one {throttle, steer} per car. */
export function stepRace(race, inputs, dt) {
  if (race.phase === 'countdown') {
    race.countdown -= dt;
    race.time += dt;
    if (race.countdown <= 0) { race.phase = 'racing'; race.countdown = 0; }
    return;
  }
  if (race.phase !== 'racing') return;
  race.time += dt;
  race.raceTime += dt;
  race.cars.forEach((car, i) => { if (!car.finished) stepCar(car, inputs[i], dt); });
  collideCars(race.cars);
  updateRace(race, dt);
  // Skid marks and spray, capped so the arrays stay small.
  for (const car of race.cars) {
    if (car.skidding) {
      race.skids.push({ x: car.x, y: car.y, a: car.angle });
      if (race.skids.length > 900) race.skids.splice(0, race.skids.length - 900);
    }
    if (car.offTrack && car.speed > 120) {
      race.spray.push({ x: car.x, y: car.y, life: 0.4 });
      if (race.spray.length > 200) race.spray.splice(0, race.spray.length - 200);
    }
  }
  for (const s of race.spray) s.life -= dt;
  race.spray = race.spray.filter((s) => s.life > 0);
}
