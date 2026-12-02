// Everything the player sees: the rain-slicked night city, the neon-edged
// circuit, the four cars, the rain, and the HUD (lap, speed, position,
// times, minimap). All drawing is canvas 2D with shapes drawn in code;
// there are no image assets. Decorations come from a seeded generator so
// the same seed paints the same city every time.
import { KMH_PER_PXS, RACE_LAPS, ROAD_HALF, SEED, WORLD } from './config.js';
import { mulberry32, range } from './rng.js';
import { sampleProgress } from './track.js';

const VIEW_W = 1280;
const VIEW_H = 720;

// --- Seeded city decorations: buildings, neon signs, puddles, rain drops.
function buildDecor() {
  const rng = mulberry32(SEED);
  const buildings = [];
  for (let i = 0; i < 90; i += 1) {
    buildings.push({
      x: range(rng, 40, WORLD.width - 40), y: range(rng, 40, WORLD.height - 40),
      w: range(rng, 60, 170), h: range(rng, 50, 130),
      shade: 10 + Math.floor(rng() * 14),
      lit: rng() < 0.55,
    });
  }
  const signs = [];
  const signColors = ['#ff2e88', '#29e6ff', '#ffb02e', '#3dff8e', '#c26bff'];
  for (let i = 0; i < 26; i += 1) {
    signs.push({
      x: range(rng, 80, WORLD.width - 80), y: range(rng, 80, WORLD.height - 80),
      w: range(rng, 26, 70), h: range(rng, 10, 18),
      color: signColors[Math.floor(rng() * signColors.length)],
    });
  }
  const puddles = [];
  for (let i = 0; i < 60; i += 1) {
    puddles.push({ x: range(rng, 0, WORLD.width), y: range(rng, 0, WORLD.height), r: range(rng, 8, 30) });
  }
  const rain = [];
  for (let i = 0; i < 260; i += 1) {
    rain.push({ x: range(rng, 0, VIEW_W), y: range(rng, 0, VIEW_H), len: range(rng, 9, 20), sp: range(rng, 520, 900) });
  }
  return { buildings, signs, puddles, rain };
}

const DECOR = buildDecor();

function fmtTime(t) {
  if (t === null || t === undefined || !isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Draw one car from above: body, cabin, stripes, headlights, rain sheen. */
function drawCar(ctx, car, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Headlight cones onto the wet road.
  const glow = ctx.createLinearGradient(22, 0, 150, 0);
  glow.addColorStop(0, 'rgba(255, 244, 200, 0.28)');
  glow.addColorStop(1, 'rgba(255, 244, 200, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.moveTo(18, -8); ctx.lineTo(150, -42); ctx.lineTo(150, 42); ctx.lineTo(18, 8);
  ctx.closePath(); ctx.fill();
  // Shadow, then body.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  roundRect(ctx, -21, -11, 44, 24, 7); ctx.fill();
  ctx.fillStyle = car.spec.color;
  roundRect(ctx, -22, -12, 44, 24, 7); ctx.fill();
  ctx.fillStyle = car.spec.dark;
  roundRect(ctx, -22, -12, 44, 24, 7); ctx.strokeStyle = car.spec.dark; ctx.lineWidth = 1.5; ctx.stroke();
  // Nose stripe and cabin.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(8, -2, 12, 4);
  ctx.fillStyle = '#0b1526';
  roundRect(ctx, -6, -8, 16, 16, 4); ctx.fill();
  ctx.fillStyle = 'rgba(160, 230, 255, 0.5)';
  roundRect(ctx, -4, -6, 9, 12, 3); ctx.fill();
  // Rear wing and wheels.
  ctx.fillStyle = car.spec.dark;
  ctx.fillRect(-24, -13, 5, 26);
  ctx.fillStyle = '#0a0a0c';
  ctx.fillRect(-16, -14, 9, 4); ctx.fillRect(-16, 10, 9, 4);
  ctx.fillRect(10, -14, 9, 4); ctx.fillRect(10, 10, 9, 4);
  // Headlights and tail lights.
  ctx.fillStyle = '#fff6c8';
  ctx.fillRect(21, -9, 2, 4); ctx.fillRect(21, 5, 2, 4);
  ctx.fillStyle = '#ff2e3e';
  ctx.fillRect(-23, -9, 2, 4); ctx.fillRect(-23, 5, 2, 4);
  if (isPlayer) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 32, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

/** The circuit: asphalt, neon edges, centre dashes, curbs and the chequered line. */
function drawTrack(ctx, race) {
  const { track } = race;
  const pts = track.samples;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Asphalt.
  ctx.beginPath();
  pts.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
  ctx.closePath();
  ctx.strokeStyle = '#1b2230';
  ctx.lineWidth = ROAD_HALF * 2;
  ctx.stroke();
  // Wet sheen: a lighter inner band.
  ctx.strokeStyle = 'rgba(90, 120, 160, 0.16)';
  ctx.lineWidth = ROAD_HALF * 2 - 26;
  ctx.stroke();
  // Neon edges: cyan on one side, magenta on the other, offset to the road edge.
  const edge = (side) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => {
      const h = track.heading[i];
      const ox = Math.cos(h + Math.PI / 2) * (ROAD_HALF - 2) * side;
      const oy = Math.sin(h + Math.PI / 2) * (ROAD_HALF - 2) * side;
      if (i === 0) ctx.moveTo(x + ox, y + oy); else ctx.lineTo(x + ox, y + oy);
    });
    ctx.closePath();
    ctx.stroke();
  };
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(41, 230, 255, 0.85)';
  ctx.shadowColor = '#29e6ff'; ctx.shadowBlur = 12;
  edge(1);
  ctx.strokeStyle = 'rgba(255, 46, 136, 0.8)';
  ctx.shadowColor = '#ff2e88';
  edge(-1);
  ctx.shadowBlur = 0;
  // Centre dashes.
  ctx.strokeStyle = 'rgba(230, 244, 255, 0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 34]);
  ctx.beginPath();
  pts.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
  // Start / finish line: chequered band across the road at sample 0.
  const [sx, sy] = pts[0];
  const h = track.heading[0];
  const px = Math.cos(h + Math.PI / 2); const py = Math.sin(h + Math.PI / 2);
  const cell = 13;
  for (let r = -6; r < 6; r += 1) {
    for (let c = 0; c < 2; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f4f8ff' : '#0a0a0c';
      ctx.fillRect(sx + px * r * cell - Math.cos(h) * cell * c, sy + py * r * cell - Math.sin(h) * cell * c, cell, cell);
    }
  }
  // Puddles on the road, catching the neon.
  ctx.fillStyle = 'rgba(120, 190, 255, 0.13)';
  for (const p of DECOR.puddles) {
    ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r, p.r * 0.55, 0.4, 0, Math.PI * 2); ctx.fill();
  }
  // Skid marks left by hard cornering.
  ctx.strokeStyle = 'rgba(5, 5, 8, 0.55)';
  ctx.lineWidth = 4;
  for (const s of race.skids) {
    ctx.beginPath();
    ctx.moveTo(s.x - Math.cos(s.a) * 8, s.y - Math.sin(s.a) * 8);
    ctx.lineTo(s.x + Math.cos(s.a) * 8, s.y + Math.sin(s.a) * 8);
    ctx.stroke();
  }
}

/** City blocks, lit windows and neon signs around the circuit. */
function drawCity(ctx) {
  ctx.fillStyle = '#070b14';
  ctx.fillRect(-100, -100, WORLD.width + 200, WORLD.height + 200);
  for (const b of DECOR.buildings) {
    ctx.fillStyle = `rgb(13, 18, ${b.shade + 14})`;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    if (b.lit) {
      ctx.fillStyle = 'rgba(255, 214, 130, 0.28)';
      const cols = Math.floor(b.w / 22); const rows = Math.floor(b.h / 20);
      for (let c = 0; c < cols; c += 1) for (let r = 0; r < rows; r += 1) {
        if ((c * 7 + r * 13 + b.x) % 5 === 0) ctx.fillRect(b.x + 6 + c * 22, b.y + 6 + r * 20, 10, 8);
      }
    }
  }
  for (const s of DECOR.signs) {
    ctx.fillStyle = s.color;
    ctx.shadowColor = s.color; ctx.shadowBlur = 14;
    ctx.fillRect(s.x, s.y, s.w, s.h);
    ctx.shadowBlur = 0;
  }
}

/** Rain streaks in screen space, falling diagonally. */
function drawRain(ctx, time) {
  ctx.strokeStyle = 'rgba(170, 210, 255, 0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const d of DECOR.rain) {
    const y = (d.y + time * d.sp) % (VIEW_H + 40) - 20;
    const x = d.x + time * 60;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 3, y + d.len);
  }
  ctx.stroke();
}

/** The HUD: lap, speed, position, times, and the minimap. */
function drawHud(ctx, race) {
  const player = race.cars[0];
  const kmh = Math.round(player.speed * KMH_PER_PXS);
  ctx.save();
  // Top-left panel.
  ctx.fillStyle = 'rgba(6, 12, 24, 0.72)';
  ctx.strokeStyle = 'rgba(41, 230, 255, 0.55)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, 16, 14, 300, 148, 12); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#eafcff';
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.font = '700 34px system-ui, sans-serif';
  ctx.fillText(`LAP ${Math.min(player.lap, RACE_LAPS)}/${RACE_LAPS}`, 32, 56);
  ctx.font = '700 44px system-ui, sans-serif';
  ctx.fillStyle = '#29e6ff';
  ctx.fillText(`${kmh}`, 32, 112);
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillStyle = '#8fb8c9';
  ctx.fillText('km/h', 118, 112);
  ctx.font = '700 26px system-ui, sans-serif';
  ctx.fillStyle = player.position === 1 ? '#3dff8e' : '#eafcff';
  ctx.fillText(`P${player.position} / 4`, 216, 108);
  ctx.font = '400 15px system-ui, sans-serif';
  ctx.fillStyle = '#8fb8c9';
  ctx.fillText(`Lap ${fmtTime(race.raceTime - player.lapStart)}`, 32, 140);
  ctx.fillText(`Best ${fmtTime(player.bestLap)}`, 170, 140);
  // Lap progress bar under the panel.
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(16, 172, 300, 8);
  ctx.fillStyle = '#29e6ff';
  ctx.fillRect(16, 172, 300 * (player.totalProgress % 1), 8);
  // Minimap, top right.
  const mw = 210; const mh = 138;
  const mx = VIEW_W - mw - 16; const my = 14;
  ctx.fillStyle = 'rgba(6, 12, 24, 0.72)';
  ctx.strokeStyle = 'rgba(41, 230, 255, 0.55)';
  roundRect(ctx, mx, my, mw, mh, 12); ctx.fill(); ctx.stroke();
  const sx = mw / WORLD.width; const sy = mh / WORLD.height;
  ctx.save();
  ctx.beginPath(); roundRect(ctx, mx, my, mw, mh, 12); ctx.clip();
  ctx.strokeStyle = 'rgba(41, 230, 255, 0.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  race.track.samples.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(mx + x * sx, my + y * sy);
    else ctx.lineTo(mx + x * sx, my + y * sy);
  });
  ctx.closePath(); ctx.stroke();
  for (const car of race.cars) {
    ctx.fillStyle = car.spec.color;
    ctx.beginPath();
    ctx.arc(mx + car.x * sx, my + car.y * sy, car === player ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#04101c'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  ctx.restore();
  // Bottom hint.
  ctx.font = '400 15px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(234, 252, 255, 0.75)';
  ctx.textAlign = 'center';
  ctx.fillText('WASD / Arrows to drive  ·  Space to brake  ·  P pause  ·  R restart  ·  M mute', VIEW_W / 2, VIEW_H - 28);
  ctx.restore();
}

/** Countdown and pause overlays, drawn over the race. */
function drawOverlay(ctx, race, screen) {
  ctx.save();
  ctx.textAlign = 'center';
  if (race.phase === 'countdown' && screen !== 'title') {
    const n = Math.ceil(race.countdown);
    ctx.font = '800 120px system-ui, sans-serif';
    ctx.fillStyle = n === 1 ? '#ffb02e' : '#29e6ff';
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 40;
    ctx.fillText(n > 0 ? String(n) : 'GO!', VIEW_W / 2, VIEW_H / 2 + 40);
    ctx.shadowBlur = 0;
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillStyle = '#eafcff';
    ctx.fillText('NEON MONSOON GRAND PRIX', VIEW_W / 2, VIEW_H / 2 - 110);
  }
  if (screen === 'paused') {
    ctx.fillStyle = 'rgba(4, 8, 16, 0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.font = '800 64px system-ui, sans-serif';
    ctx.fillStyle = '#eafcff';
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2);
    ctx.font = '400 20px system-ui, sans-serif';
    ctx.fillStyle = '#8fb8c9';
    ctx.fillText('Press P to resume · R to restart', VIEW_W / 2, VIEW_H / 2 + 44);
  }
  ctx.restore();
}

/** Title screen: the circuit behind a big neon title and a start button. */
function drawTitle(ctx, race) {
  ctx.save();
  ctx.fillStyle = 'rgba(4, 8, 16, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.font = '800 84px system-ui, sans-serif';
  ctx.fillStyle = '#29e6ff';
  ctx.shadowColor = '#29e6ff'; ctx.shadowBlur = 34;
  ctx.fillText('NEON MONSOON', VIEW_W / 2, 250);
  ctx.shadowBlur = 0;
  ctx.font = '800 44px system-ui, sans-serif';
  ctx.fillStyle = '#ff2e88';
  ctx.shadowColor = '#ff2e88'; ctx.shadowBlur = 22;
  ctx.fillText('GRAND PRIX', VIEW_W / 2, 306);
  ctx.shadowBlur = 0;
  ctx.font = '400 22px system-ui, sans-serif';
  ctx.fillStyle = '#eafcff';
  ctx.fillText('A 3-lap night street race in the rain  ·  4 cars  ·  first across the line wins', VIEW_W / 2, 352);
  // Start button.
  ctx.fillStyle = '#29e6ff';
  roundRect(ctx, VIEW_W / 2 - 130, 396, 260, 62, 12); ctx.fill();
  ctx.fillStyle = '#04101c';
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.fillText('START RACE', VIEW_W / 2, 436);
  ctx.font = '400 18px system-ui, sans-serif';
  ctx.fillStyle = '#8fb8c9';
  ctx.fillText('or press Enter  ·  WASD / Arrows to drive, Space to brake', VIEW_W / 2, 496);
  ctx.font = '400 16px system-ui, sans-serif';
  ctx.fillText('COMET-7 (cyan) vs VIOLET-3, AMBER-9 and JADE-5', VIEW_W / 2, 528);
  ctx.restore();
}

/** Results screen after the player finishes: the full finishing order. */
function drawResults(ctx, race) {
  ctx.save();
  ctx.fillStyle = 'rgba(4, 8, 16, 0.78)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  const player = race.cars[0];
  ctx.font = '800 56px system-ui, sans-serif';
  ctx.fillStyle = player.position === 1 ? '#3dff8e' : '#29e6ff';
  ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 26;
  ctx.fillText(player.position === 1 ? 'YOU WIN THE MONSOON!' : `FINISHED P${player.position}`, VIEW_W / 2, 130);
  ctx.shadowBlur = 0;
  ctx.font = '400 22px system-ui, sans-serif';
  ctx.fillStyle = '#eafcff';
  ctx.fillText(`Best lap ${fmtTime(player.bestLap)}  ·  Total ${fmtTime(player.finishTime)}`, VIEW_W / 2, 168);
  const rows = race.results || [];
  ctx.textAlign = 'left';
  rows.forEach((r, i) => {
    const y = 224 + i * 62;
    ctx.fillStyle = i === 0 ? 'rgba(61, 255, 142, 0.14)' : 'rgba(255,255,255,0.05)';
    roundRect(ctx, VIEW_W / 2 - 300, y - 34, 600, 50, 10); ctx.fill();
    ctx.fillStyle = r.color;
    ctx.beginPath(); ctx.arc(VIEW_W / 2 - 268, y - 9, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#eafcff';
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.fillText(`P${r.position}`, VIEW_W / 2 - 240, y);
    ctx.fillText(r.name, VIEW_W / 2 - 180, y);
    ctx.font = '400 20px system-ui, sans-serif';
    ctx.fillStyle = '#8fb8c9';
    ctx.fillText(r.finishTime ? fmtTime(r.finishTime) : `Lap ${r.laps}/${RACE_LAPS}`, VIEW_W / 2 + 120, y);
  });
  ctx.textAlign = 'center';
  ctx.font = '400 20px system-ui, sans-serif';
  ctx.fillStyle = '#eafcff';
  ctx.fillText('Press R to race again', VIEW_W / 2, 224 + rows.length * 62 + 30);
  ctx.restore();
}

/** Draw one frame. `screen` is title | racing | paused | results. */
export function draw(ctx, race, screen, time) {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  const player = race.cars[0];
  let camX = Math.max(VIEW_W / 2 - 140, Math.min(WORLD.width - VIEW_W / 2 + 140, player.x));
  let camY = Math.max(VIEW_H / 2 - 140, Math.min(WORLD.height - VIEW_H / 2 + 140, player.y));
  // On the title screen the grid sits below the start button, not behind it.
  if (screen === 'title') camY -= 420;
  const scale = 0.62;
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.scale(scale, scale);
  ctx.translate(-camX, -camY);
  drawCity(ctx);
  drawTrack(ctx, race);
  for (const car of race.cars) drawCar(ctx, car, car === player);
  ctx.restore();
  drawRain(ctx, time);
  if (screen === 'racing' || screen === 'paused') drawHud(ctx, race);
  if (screen === 'title') drawTitle(ctx, race);
  if (screen === 'results') drawResults(ctx, race);
  drawOverlay(ctx, race, screen);
}

export { VIEW_W, VIEW_H, fmtTime };
