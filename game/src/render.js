// All drawing: desert canyon, asphalt circuit, cars, particles, HUD,
// minimap, countdown, title and results screens. Logical view 1280x720;
// the camera follows the player with a small shake on impacts.
import { CAR, FONT, PALETTE, TOTAL_LAPS, TRACK } from './config.js';
import {
  SCREEN_COUNTDOWN, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_RESULTS, SCREEN_TITLE,
  formatTime, ordinal, racePosition,
} from './world.js';

const VIEW_W = 1280;
const VIEW_H = 720;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let decor = null; // precomputed rocks, cacti, dunes (seeded, stable)

  function buildDecor(world) {
    const rand = world.rand;
    decor = { rocks: [], cacti: [], dunes: [], stands: [] };
    for (let i = 0; i < 140; i++) {
      const x = rand() * 6500;
      const y = rand() * 4250;
      decor.rocks.push({ x, y, r: 8 + rand() * 26, rot: rand() * Math.PI });
    }
    for (let i = 0; i < 70; i++) {
      decor.cacti.push({ x: rand() * 6500, y: rand() * 4250, s: 0.7 + rand() * 0.9 });
    }
    for (let i = 0; i < 40; i++) {
      decor.dunes.push({ x: rand() * 6500, y: rand() * 4250, rx: 60 + rand() * 120, ry: 16 + rand() * 26 });
    }
    // Grandstand beside the start straight.
    decor.stands.push({ x: 2375, y: 3100, w: 1050, h: 225 });
  }

  function trackPath(track, width) {
    ctx.beginPath();
    const s = track.samples;
    ctx.moveTo(s[0][0], s[0][1]);
    for (let i = 1; i < s.length; i++) ctx.lineTo(s[i][0], s[i][1]);
    ctx.closePath();
    return ctx;
  }

  function drawWorld(world) {
    const { track } = world;
    if (!decor) buildDecor(world);
    // Sand base with a warm dusk gradient, filled well past the world edge
    // so the camera never shows the void beyond the canyon.
    ctx.fillStyle = PALETTE.sand;
    ctx.fillRect(-2000, -2000, 10500, 8250);
    const g = ctx.createLinearGradient(0, 0, 0, 4250);
    g.addColorStop(0, '#f0b070');
    g.addColorStop(0.55, PALETTE.sand);
    g.addColorStop(1, '#c97e42');
    ctx.fillStyle = g;
    ctx.fillRect(-2000, -2000, 10500, 8250);
    // Dunes.
    ctx.fillStyle = 'rgba(190, 120, 60, 0.35)';
    for (const d of decor.dunes) {
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, d.rx, d.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Canyon rocks (outside the track only, roughly).
    for (const r of decor.rocks) {
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.rotate(r.rot);
      ctx.fillStyle = PALETTE.rock;
      ctx.beginPath();
      ctx.moveTo(-r.r, 0);
      ctx.lineTo(-r.r * 0.4, -r.r * 0.8);
      ctx.lineTo(r.r * 0.7, -r.r * 0.5);
      ctx.lineTo(r.r, r.r * 0.4);
      ctx.lineTo(-r.r * 0.5, r.r * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.rockDark;
      ctx.beginPath();
      ctx.moveTo(-r.r * 0.4, -r.r * 0.8);
      ctx.lineTo(r.r * 0.7, -r.r * 0.5);
      ctx.lineTo(r.r * 0.3, r.r * 0.2);
      ctx.lineTo(-r.r * 0.2, r.r * 0.1);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    // Grandstand.
    for (const st of decor.stands) {
      ctx.fillStyle = '#5b2d4e';
      ctx.fillRect(st.x, st.y, st.w, st.h);
      ctx.fillStyle = '#ff9e45';
      ctx.fillRect(st.x, st.y, st.w, 24);
      ctx.fillStyle = '#ffd23e';
      for (let i = 0; i < 24; i++) {
        ctx.fillRect(st.x + 30 + i * 40, st.y + 55 + (i % 3) * 45, 20, 20);
      }
    }
    // Asphalt: wide dark stroke under the centreline, then edge lines.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = TRACK.width;
    trackPath(track);
    ctx.stroke();
    // Curbs: red/white dashes along both edges.
    const half = TRACK.width / 2;
    for (const side of [-1, 1]) {
      for (let i = 0; i < track.count; i += 14) {
        const p = track.samples[i];
        const h = track.heading[i];
        const nx = Math.cos(h + Math.PI / 2) * side;
        const ny = Math.sin(h + Math.PI / 2) * side;
        const p2 = track.samples[(i + 7) % track.count];
        ctx.strokeStyle = (Math.floor(i / 14) % 2 === 0) ? PALETTE.curbA : PALETTE.curbB;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(p[0] + nx * half, p[1] + ny * half);
        ctx.lineTo(p2[0] + nx * half, p2[1] + ny * half);
        ctx.stroke();
      }
    }
    // Centre dashes.
    ctx.strokeStyle = 'rgba(244, 241, 230, 0.75)';
    ctx.lineWidth = 4;
    ctx.setLineDash([26, 34]);
    trackPath(track);
    ctx.stroke();
    ctx.setLineDash([]);
    // Start/finish: checkered band across the road at sample 0.
    const s0 = track.samples[0];
    const h0 = track.heading[0];
    const nx0 = Math.cos(h0 + Math.PI / 2);
    const ny0 = Math.sin(h0 + Math.PI / 2);
    const cell = 11;
    for (let r = -6; r < 6; r++) {
      for (let c = 0; c < 2; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f4f1e6';
        const bx = s0[0] + nx0 * r * cell - Math.cos(h0) * c * cell;
        const by = s0[1] + ny0 * r * cell - Math.sin(h0) * c * cell;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(h0);
        ctx.fillRect(0, 0, cell, cell);
        ctx.restore();
      }
    }
    // Cacti (drawn after the road so a few overlap the edge nicely).
    for (const c of decor.cacti) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(c.s, c.s);
      ctx.strokeStyle = '#3f7d44';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -26);
      ctx.moveTo(-9, -8);
      ctx.lineTo(-9, -18);
      ctx.lineTo(0, -18);
      ctx.moveTo(9, -12);
      ctx.lineTo(9, -22);
      ctx.lineTo(0, -22);
      ctx.stroke();
      ctx.restore();
    }
    // Particles (dust / drift smoke).
    for (const pt of world.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.max) * 0.55;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Cars, sorted so the player draws on top when overlapping.
    const sorted = [...world.cars].sort((a, b) => (a.slot === 0 ? 1 : 0) - (b.slot === 0 ? 1 : 0));
    for (const car of sorted) drawCar(car);
  }

  function drawCar(car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(2, 4, CAR.length / 2 + 2, CAR.width / 2 + 3, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body.
    ctx.fillStyle = car.color;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 2;
    roundRect(-CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 7);
    ctx.fill();
    ctx.stroke();
    // Nose stripe + cockpit.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(CAR.length / 2 - 12, -CAR.width / 2 + 3, 5, CAR.width - 6);
    ctx.fillStyle = '#1b2430';
    roundRect(-6, -8, 14, 16, 5);
    ctx.fill();
    // Rear wing.
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(-CAR.length / 2 - 2, -CAR.width / 2 - 2, 5, CAR.width + 4);
    // Wheels.
    ctx.fillStyle = '#111111';
    for (const [wx, wy] of [[-13, -CAR.width / 2], [13, -CAR.width / 2], [-13, CAR.width / 2], [13, CAR.width / 2]]) {
      ctx.fillRect(wx - 4, wy - (wy < 0 ? 3 : 0), 9, 4);
    }
    // Player marker: chevron above the car.
    if (car.slot === 0) {
      ctx.rotate(-car.angle);
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.moveTo(0, -30);
      ctx.lineTo(-8, -42);
      ctx.lineTo(8, -42);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelBorder;
    ctx.lineWidth = 1.5;
    roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();
  }

  function text(str, x, y, size, color, align = 'left', weight = 700) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, x, y);
  }

  function drawHud(world) {
    const p = world.player;
    const place = racePosition(world, p);
    const speedKmh = Math.round(Math.abs(p.speed) * 0.45);
    // Top-left: position + lap.
    panel(18, 16, 250, 96);
    text(ordinal(place), 34, 62, 40, place === 1 ? PALETTE.green : PALETTE.text);
    text(`/ ${world.cars.length}`, 34 + ctx.measureText(ordinal(place)).width + 8, 62, 22, PALETTE.muted);
    text(`LAP ${Math.min(p.lap + 1, TOTAL_LAPS)}/${TOTAL_LAPS}`, 34, 96, 26, PALETTE.accent);
    // Top-centre: race clock + message.
    panel(500, 16, 280, 56);
    text(formatTime(world.raceTime), 640, 54, 28, PALETTE.text, 'center');
    if (world.message && world.raceTime < world.messageUntil) {
      ctx.font = `800 44px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd23e';
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 6;
      ctx.strokeText(world.message, 640, 150);
      ctx.fillText(world.message, 640, 150);
    }
    // Top-right: speed.
    panel(1012, 16, 250, 96);
    text(`${speedKmh}`, 1137, 66, 44, PALETTE.text, 'center');
    text('km/h', 1137, 96, 18, PALETTE.muted, 'center');
    // Bottom-left: lap times.
    panel(18, 592, 250, 110);
    text('LAST LAP', 34, 622, 15, PALETTE.muted);
    text(formatTime(p.lapTimes[p.lapTimes.length - 1]), 34, 650, 24, PALETTE.text);
    text('BEST LAP', 34, 678, 15, PALETTE.muted);
    text(formatTime(p.bestLap), 34, 700, 20, PALETTE.green);
    // Bottom-right: minimap.
    drawMinimap(world);
    // Touch buttons (also clickable with a mouse).
    drawTouchButtons(world);
    if (p.offTrack) {
      text('OFF TRACK — SLOW!', 640, 96, 22, '#ff8a5c', 'center');
    }
  }

  function drawMinimap(world) {
    const { track } = world;
    const mw = 210;
    const mh = 110;
    const mx = 1280 - mw - 18;
    const my = 720 - mh - 18;
    panel(mx - 8, my - 8, mw + 16, mh + 16);
    const sx = mw / 6500;
    const sy = mh / 4250;
    ctx.strokeStyle = 'rgba(244,241,230,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    track.samples.forEach(([x, y], i) => {
      const px = mx + x * sx;
      const py = my + y * sy;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.stroke();
    for (const car of world.cars) {
      ctx.fillStyle = car.slot === 0 ? '#ffd23e' : car.color;
      ctx.beginPath();
      ctx.arc(mx + car.x * sx, my + car.y * sy, car.slot === 0 ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Touch/mouse buttons: left/right bottom-left, brake/gas bottom-right.
  // drawTouchButtons also publishes their hit boxes for input.js.
  function drawTouchButtons(world) {
    const btns = [
      { id: 'left', x: 290, y: 620, w: 74, h: 74, label: '◀' },
      { id: 'right', x: 372, y: 620, w: 74, h: 74, label: '▶' },
      { id: 'brake', x: 770, y: 620, w: 74, h: 74, label: '▼' },
      { id: 'gas', x: 852, y: 620, w: 74, h: 74, label: '▲' },
    ];
    world.touchButtons = btns;
    const active = world.touchActive || {};
    for (const b of btns) {
      ctx.fillStyle = active[b.id] ? 'rgba(255,158,69,0.75)' : 'rgba(16,10,26,0.55)';
      ctx.strokeStyle = PALETTE.panelBorder;
      ctx.lineWidth = 1.5;
      roundRect(b.x, b.y, b.w, b.h, 12);
      ctx.fill();
      ctx.stroke();
      text(b.label, b.x + b.w / 2, b.y + b.h / 2 + 9, 26, PALETTE.text, 'center');
    }
  }

  function drawTitle(world) {
    ctx.fillStyle = 'rgba(20, 8, 30, 0.45)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text('DUSK CANYON GP', 640, 190, 72, '#ff9e45', 'center', 800);
    text('SUNSET DESERT GRAND PRIX  •  8 RACERS  •  3 LAPS', 640, 235, 22, PALETTE.text, 'center');
    panel(380, 280, 520, 150);
    text('ARROWS / WASD — steer & throttle', 640, 322, 20, PALETTE.text, 'center');
    text('SPACE — drift  •  P — pause  •  R — restart', 640, 352, 20, PALETTE.text, 'center');
    text('Mouse / touch buttons work too', 640, 382, 20, PALETTE.muted, 'center');
    text('PRESS ENTER OR CLICK TO RACE', 640, 480, 26, '#ffd23e', 'center');
    text('Start last on the grid. Win the canyon.', 640, 520, 18, PALETTE.muted, 'center');
    if (world.bestLapEver) {
      text(`Best lap ever: ${formatTime(world.bestLapEver)}`, 640, 560, 18, PALETTE.green, 'center');
    }
  }

  function drawCountdown(world) {
    drawHud(world);
    const n = world.countdownShown;
    ctx.font = `800 150px ${FONT}`;
    ctx.textAlign = 'center';
    const label = n >= 1 ? String(n) : 'GO!';
    ctx.fillStyle = n >= 1 ? '#ffd23e' : PALETTE.green;
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.lineWidth = 10;
    ctx.strokeText(label, 640, 250);
    ctx.fillText(label, 640, 250);
    text('GET READY', 640, 520, 26, PALETTE.text, 'center');
  }

  function drawResults(world) {
    ctx.fillStyle = 'rgba(20, 8, 30, 0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const p = world.player;
    const place = p.finishPlace ?? racePosition(world, p);
    text('RACE COMPLETE', 640, 110, 54, '#ff9e45', 'center', 800);
    text(`YOU FINISHED ${ordinal(place).toUpperCase()}  •  ${formatTime(p.totalTime)}`, 640, 165, 28, place === 1 ? PALETTE.green : PALETTE.text, 'center');
    panel(290, 200, 700, 330);
    text('POS', 330, 240, 18, PALETTE.muted);
    text('DRIVER', 420, 240, 18, PALETTE.muted);
    text('TOTAL TIME', 660, 240, 18, PALETTE.muted);
    text('BEST LAP', 860, 240, 18, PALETTE.muted);
    (world.results || []).forEach((r, i) => {
      const y = 278 + i * 30;
      text(ordinal(r.place), 330, y, 20, r.name === 'YOU' ? '#ffd23e' : PALETTE.text);
      text(r.name, 420, y, 20, r.color);
      text(formatTime(r.totalTime), 660, y, 20, PALETTE.text);
      text(formatTime(r.bestLap), 860, y, 20, PALETTE.text);
    });
    text('PRESS R TO RACE AGAIN  •  ENTER FOR TITLE', 640, 580, 22, '#ffd23e', 'center');
  }

  function drawPaused(world) {
    drawHud(world);
    ctx.fillStyle = 'rgba(20, 8, 30, 0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text('PAUSED', 640, 330, 64, PALETTE.text, 'center', 800);
    text('P to resume  •  R to restart', 640, 380, 22, PALETTE.muted, 'center');
  }

  function draw(world) {
    // Fit the 1280x720 logical view into the canvas, letterboxed.
    const cw = canvas.width;
    const ch = canvas.height;
    const scale = Math.min(cw / VIEW_W, ch / VIEW_H);
    const ox = (cw - VIEW_W * scale) / 2;
    const oy = (ch - VIEW_H * scale) / 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#1a0f28';
    ctx.fillRect(0, 0, cw, ch);
    // Camera: follow the player, zoomed so the next corner is visible.
    // Tighter on the grid (countdown) so the cars read big.
    const zoom = (world.screen === SCREEN_COUNTDOWN ? 0.85 : 0.72) * scale;
    const shakeX = world.shake ? (Math.random() - 0.5) * world.shake : 0;
    const shakeY = world.shake ? (Math.random() - 0.5) * world.shake : 0;
    const p = world.player;
    const camX = p.x + Math.cos(p.angle) * 90 + shakeX;
    const camY = p.y + Math.sin(p.angle) * 90 + shakeY;
    ctx.setTransform(zoom, 0, 0, zoom, ox + VIEW_W * scale / 2 - camX * zoom, oy + VIEW_H * scale / 2 - camY * zoom);
    drawWorld(world);
    // HUD in screen space.
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    if (world.screen === SCREEN_TITLE) {
      // Title shows the track from above: draw the world zoomed out instead.
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#1a0f28';
      ctx.fillRect(0, 0, cw, ch);
      const z = Math.min(cw / 6500, ch / 4250) * 0.98;
      ctx.setTransform(z, 0, 0, z, (cw - 6500 * z) / 2, (ch - 4250 * z) / 2);
      drawWorld(world);
      ctx.setTransform(scale, 0, 0, scale, ox, oy);
      drawTitle(world);
      return;
    }
    if (world.screen === SCREEN_COUNTDOWN) { drawCountdown(world); return; }
    if (world.screen === SCREEN_PLAY) { drawHud(world); return; }
    if (world.screen === SCREEN_PAUSED) { drawPaused(world); return; }
    if (world.screen === SCREEN_RESULTS) { drawResults(world); return; }
    drawHud(world);
  }

  return { draw, VIEW_W, VIEW_H };
}
