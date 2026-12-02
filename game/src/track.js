// The circuit as a sampled centreline. The control points in config.js are
// joined with a closed Catmull-Rom spline and sampled into many small
// segments; every distance, lap and steering question is answered from
// those samples, so the track the cars drive and the track the screen
// draws are the same line.
import { TRACK_POINTS, ROAD_HALF } from './config.js';

const SAMPLES_PER_SPAN = 24;

/** One Catmull-Rom point on the closed loop, t in [0, 1) of a span. */
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled centreline: points, headings and cumulative lengths. */
export function buildTrack() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SPAN; k += 1) {
      samples.push(catmull(p0, p1, p2, p3, k / SAMPLES_PER_SPAN));
    }
  }
  const count = samples.length;
  const heading = new Array(count);
  const dist = new Array(count + 1).fill(0);
  for (let i = 0; i < count; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % count];
    heading[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
    dist[i + 1] = dist[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return { samples, heading, dist, length: dist[count], count };
}

/** Index of the sample nearest to (x, y), searching around a hint index. */
export function nearestSample(track, x, y, hint) {
  const { samples, count } = track;
  let best = hint % count;
  let bestD = Infinity;
  // Search a window around the hint first (a car never teleports), then
  // fall back to a full scan when the window found nothing close.
  for (let off = -40; off <= 40; off += 1) {
    const i = (hint + off + count) % count;
    const dx = samples[i][0] - x;
    const dy = samples[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  if (bestD > ROAD_HALF * ROAD_HALF * 4) {
    for (let i = 0; i < count; i += 1) {
      const dx = samples[i][0] - x;
      const dy = samples[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

/** Progress along the lap, 0 at the start line and 1 just before it again. */
export function sampleProgress(track, index) {
  return track.dist[index] / track.length;
}

/** A point on the centreline `ahead` samples past `index`, plus a sideways offset. */
export function pointAhead(track, index, ahead, lateral) {
  const i = (((index + ahead) % track.count) + track.count) % track.count;
  const [x, y] = track.samples[i];
  const h = track.heading[i];
  return [x + Math.cos(h + Math.PI / 2) * lateral, y + Math.sin(h + Math.PI / 2) * lateral, h];
}

/** Curvature ahead: how sharply the road turns in the next stretch. */
export function curvatureAhead(track, index, span) {
  const h0 = track.heading[index % track.count];
  const h1 = track.heading[(index + span) % track.count];
  let d = h1 - h0;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return Math.abs(d);
}
