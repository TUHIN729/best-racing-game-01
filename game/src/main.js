// Neon Monsoon Grand Prix: the entry point. A fixed-step loop (60 Hz),
// keyboard + mouse input, the four screens (title, racing, paused,
// results) and the ?shot= scenes for screenshots. ?selftest=1 runs a full
// autopiloted race in-page and writes the result into the document, so a
// headless browser can prove a lap counts and a race finishes.
import { STEP, createRace, stepRace } from './physics.js';
import { allDriveInputs, driveInput } from './ai.js';
import { draw, VIEW_W, VIEW_H } from './render.js';
import { stageShot } from './shots.js';
import { createAudio } from './audio.js';
import { KMH_PER_PXS, RACE_LAPS } from './config.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const audio = createAudio();
// A read-only handle for live play-testing from a headless browser.
window.__neon = {
  get race() { return race; },
  get screen() { return screen; },
  get paused() { return paused; },
};

let race = createRace();
let screen = 'title';
let time = 0;
let lastLap = 1;
let lastCountdown = 4;
let paused = false;

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(VIEW_W * dpr);
  canvas.height = Math.round(VIEW_H * dpr);
  canvas.style.width = '100vw';
  canvas.style.height = '100vh';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // Keep the 1280x720 view fitted: the canvas is scaled by CSS, the
  // drawing coordinates stay in the 1280x720 view box.
  const scale = Math.min(canvas.width / VIEW_W, canvas.height / VIEW_H);
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, (canvas.width - VIEW_W * dpr * scale) / 2, (canvas.height - VIEW_H * dpr * scale) / 2);
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const keys = new Set();
function playerInput() {
  const up = keys.has('ArrowUp') || keys.has('KeyW');
  const down = keys.has('ArrowDown') || keys.has('KeyS');
  const left = keys.has('ArrowLeft') || keys.has('KeyA');
  const right = keys.has('ArrowRight') || keys.has('KeyD');
  const brake = keys.has('Space');
  return {
    throttle: brake ? -1 : up ? 1 : down ? -0.6 : 0,
    steer: (left ? -1 : 0) + (right ? 1 : 0),
  };
}

function startRace() {
  race = createRace();
  screen = 'racing';
  lastLap = 1;
  lastCountdown = 4;
  paused = false;
  audio.unlock();
}

function announce() {
  const p = race.cars[0];
  statusEl.textContent = screen === 'title'
    ? 'Neon Monsoon Grand Prix. Press Enter to start the race.'
    : `Lap ${Math.min(p.lap, RACE_LAPS)} of ${RACE_LAPS}, position ${p.position} of 4, ${Math.round(p.speed * KMH_PER_PXS)} kilometres per hour.`;
}

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  audio.unlock();
  if (e.code === 'Enter' && screen === 'title') { startRace(); return; }
  if (e.code === 'KeyR') { startRace(); return; }
  if (e.code === 'KeyP' && (screen === 'racing' || screen === 'paused')) {
    paused = !paused;
    screen = paused ? 'paused' : 'racing';
    return;
  }
  if (e.code === 'KeyM') { audio.setMuted(!audio.isMuted()); return; }
  keys.add(e.code);
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
canvas.addEventListener('click', (e) => {
  audio.unlock();
  if (screen !== 'title') return;
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) / rect.width * VIEW_W;
  const y = (e.clientY - rect.top) / rect.height * VIEW_H;
  if (x > VIEW_W / 2 - 130 && x < VIEW_W / 2 + 130 && y > 396 && y < 458) startRace();
});

// --- Screenshot scenes: stage the race, draw one frame, stop.
const shot = params.get('shot');
if (shot) {
  const staged = stageShot(shot, race);
  screen = staged.screen;
  time = shot === 'race' ? 55 : shot === 'finish' ? 68 : shot === 'results' ? 320 : 2;
  draw(ctx, race, screen, time);
  announce();
} else if (params.get('selftest')) {
  // Headless check: autopilot the whole race and report the outcome.
  runSelfTest();
} else {
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    time += dt;
    if (!paused && screen === 'racing') {
      acc += dt;
      while (acc >= STEP) {
        acc -= STEP;
        const inputs = race.cars.map((_, i) => (i === 0 ? playerInput() : driveInput(race, i)));
        stepRace(race, inputs, STEP);
        const p = race.cars[0];
        if (p.lap !== lastLap) { lastLap = p.lap; if (!p.finished) audio.lap(); }
        if (race.phase === 'countdown') {
          const n = Math.ceil(race.countdown);
          if (n !== lastCountdown) { lastCountdown = n; audio.count(n === 1); }
        }
        if (race.over && screen !== 'results') { screen = 'results'; audio.finish(); }
      }
      audio.engine(race.cars[0].speed, race.cars[0].skidding);
    }
    draw(ctx, race, paused ? 'paused' : screen, time);
    announce();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function runSelfTest() {
  const testRace = createRace();
  const maxSteps = Math.round(600 / STEP);
  let steps = 0;
  let finishedAt = null;
  for (; steps < maxSteps; steps += 1) {
    stepRace(testRace, allDriveInputs(testRace), STEP);
    if (testRace.over) { finishedAt = testRace.raceTime; break; }
  }
  const p = testRace.cars[0];
  const result = {
    finished: testRace.over,
    playerPosition: p.position,
    playerLap: p.lap,
    playerLapTimes: p.lapTimes.map((t) => Number(t.toFixed(3))),
    playerBestLap: p.bestLap === null ? null : Number(p.bestLap.toFixed(3)),
    finishTime: finishedAt === null ? null : Number(finishedAt.toFixed(3)),
    steps,
    cars: testRace.cars.map((c) => ({ name: c.spec.name, lap: c.lap, position: c.position, finished: c.finished })),
  };
  const pre = document.createElement('pre');
  pre.id = 'selftest';
  pre.textContent = JSON.stringify(result);
  document.body.appendChild(pre);
  draw(ctx, testRace, testRace.over ? 'results' : 'racing', 320);
}
