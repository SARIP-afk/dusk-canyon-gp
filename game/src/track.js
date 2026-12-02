// The circuit: a closed Catmull-Rom spline through TRACK.points, sampled
// into a dense polyline with cumulative lengths. Everything about racing
// (progress, checkpoints, off-track, AI racing line) is measured against it.
import { TRACK } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const pts = TRACK.points;
  const n = pts.length;
  const per = Math.max(4, Math.floor(TRACK.samples / n));
  const samples = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let j = 0; j < per; j++) samples.push(catmullRom(p0, p1, p2, p3, j / per));
  }
  // Cumulative length and heading per sample.
  const count = samples.length;
  const cum = new Array(count + 1).fill(0);
  for (let i = 1; i <= count; i++) {
    const a = samples[i - 1];
    const b = samples[i % count];
    cum[i] = cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const length = cum[count];
  const heading = samples.map((_, i) => {
    const a = samples[(i - 1 + count) % count];
    const b = samples[(i + 1) % count];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  });
  // Racing line: the centreline eased toward the inside of each corner.
  // Offset is proportional to local curvature, capped so cars stay on road.
  const line = samples.map((p, i) => {
    const h0 = heading[(i - 6 + count) % count];
    const h1 = heading[(i + 6) % count];
    let dh = h1 - h0;
    while (dh > Math.PI) dh -= 2 * Math.PI;
    while (dh < -Math.PI) dh += 2 * Math.PI;
    const curve = Math.max(-1, Math.min(1, dh * 14));
    const nx = Math.cos(heading[i] + Math.PI / 2);
    const ny = Math.sin(heading[i] + Math.PI / 2);
    const off = curve * 26;
    return [p[0] + nx * off, p[1] + ny * off];
  });
  // Checkpoint sample indices, evenly spaced; index 0 is the start line.
  const checkpoints = [];
  for (let k = 0; k < TRACK.checkpoints; k++) {
    checkpoints.push(Math.floor((k * count) / TRACK.checkpoints));
  }
  return { samples, cum, length, heading, line, count, checkpoints };
}

// Nearest sample to (x, y), searching a window around a previous guess
// (cars move a few samples a frame) with a full scan as a fallback.
export function nearestSample(track, x, y, guess) {
  const { samples, count } = track;
  let best = guess ?? 0;
  let bestD = Infinity;
  const scan = (from, to) => {
    for (let i = from; i < to; i++) {
      const idx = ((i % count) + count) % count;
      const dx = samples[idx][0] - x;
      const dy = samples[idx][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = idx; }
    }
  };
  if (guess === undefined || guess === null) {
    scan(0, count);
  } else {
    scan(guess - 60, guess + 60);
    // If the window's best is suspiciously far, the car jumped: rescan all.
    if (bestD > 220 * 220) { bestD = Infinity; scan(0, count); }
  }
  const dx = samples[best][0] - x;
  const dy = samples[best][1] - y;
  return { index: best, dist: Math.sqrt(bestD), dx, dy };
}

// Distance along the track (0..length) for a sample index.
export function sampleDistance(track, index) {
  return track.cum[index];
}

// Point on the centreline `ahead` world units past sample `index`.
export function pointAhead(track, index, ahead) {
  const target = (track.cum[index] + ahead) % track.length;
  // Binary search the cumulative table.
  let lo = 0;
  let hi = track.count;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (track.cum[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.max(0, lo - 1);
  const segLen = track.cum[i + 1] - track.cum[i] || 1;
  const t = (target - track.cum[i]) / segLen;
  const a = track.samples[i];
  const b = track.samples[(i + 1) % track.count];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, track.heading[(i + 1) % track.count]];
}
