// The autopilot: what the AI rivals do, and what steers the player's car in
// screenshot scenes and self-tests. Each car aims at a point ahead on the
// centreline, offset to its own racing line, and brakes for corners it can
// see coming. All decisions are pure functions of the race state.
import { curvatureAhead, pointAhead } from './track.js';
import { PHYSICS } from './config.js';

function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

/** Racing line offset for a car: each rival holds a different lane. */
export function laneOffset(carIndex) {
  return [-26, 26, -8, 44][carIndex % 4];
}

/** The speed a car should carry into the corner `span` samples ahead. */
export function cornerSpeed(track, sample, skill) {
  const bend = curvatureAhead(track, sample, 50);
  // bend is radians over 50 samples (~640 px); a hairpin reads ~1.4 rad.
  const target = 560 - Math.min(340, bend * 260);
  return target * (0.9 + 0.1 * skill);
}

/** Steering + throttle for one car, given its index in the race. */
export function driveInput(race, carIndex) {
  const car = race.cars[carIndex];
  const { track } = race;
  if (car.finished) return { throttle: 0, steer: 0 };
  const speed = car.speed;
  const look = Math.round(14 + speed * 0.045);
  // Off the road, aim straight at the nearest bit of asphalt to rejoin.
  const [tx, ty] = car.offTrack
    ? pointAhead(track, car.sample, 4, 0)
    : pointAhead(track, car.sample, look, laneOffset(carIndex));
  const want = Math.atan2(ty - car.y, tx - car.x);
  const diff = wrapAngle(want - car.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.4));
  const target = cornerSpeed(track, car.sample, car.spec.skill);
  let throttle = 1;
  if (speed > target * 1.25) throttle = -1;      // hard brake for the corner
  else if (speed > target) throttle = 0.25;      // lift, scrub speed gently
  if (car.offTrack) throttle = 0.7;
  // A slow car ahead in the same lane: lift, don't ram it.
  for (let i = 0; i < race.cars.length; i += 1) {
    if (i === carIndex) continue;
    const other = race.cars[i];
    const dx = other.x - car.x; const dy = other.y - car.y;
    const ahead = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
    const side = Math.abs(dx * Math.sin(car.angle) - dy * Math.cos(car.angle));
    if (ahead > 0 && ahead < 70 && side < 40 && other.speed < speed - 30) throttle = 0.3;
  }
  return { throttle, steer };
}

/** Inputs for every car: the player uses driveInput too in scripted scenes. */
export function allDriveInputs(race) {
  return race.cars.map((_, i) => driveInput(race, i));
}
