// Sunpetal Speedway — rendering.
// Top-down canvas art, all procedural: mown meadow stripes, sunflower
// patches, a kerbed asphalt ribbon, little karts with drivers and shadows,
// and a HUD that always answers "which lap, which place, how fast, what
// item". No images, no fonts, no network — just paths.

import {
  WORLD, TRACK_WIDTH, CENTERLINE, TREES, FLOWERS, TUFTS, SPECKLES, ROCKS,
  SUNFLOWERS, pointAt, LAP_LENGTH,
} from './track.js';
import { TOTAL_LAPS, ITEMS, formatTime, ordinal } from './sim.js';

const FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function panel(ctx, x, y, w, h, r = 14) {
  ctx.fillStyle = 'rgba(18, 32, 24, 0.72)';
  rr(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

// ---- world -----------------------------------------------------------------

function drawMeadow(ctx, view) {
  ctx.fillStyle = '#69a84f';
  ctx.fillRect(view.x0, view.y0, view.w, view.h);
  // Mown stripes, diagonal bands across the whole field.
  ctx.save();
  ctx.beginPath();
  ctx.rect(view.x0, view.y0, view.w, view.h);
  ctx.clip();
  ctx.translate(view.cx, view.cy);
  ctx.rotate(-0.42);
  const span = Math.hypot(view.w, view.h);
  ctx.fillStyle = 'rgba(255,255,220,0.07)';
  for (let x = -span; x < span; x += 260) ctx.fillRect(x, -span, 130, span * 2);
  ctx.restore();

  // Flower dots and grass tufts inside the view.
  const flowerColors = ['#ffffff', '#ffd6e0', '#ffe45e', '#cdb4f6', '#ffb703'];
  for (const f of FLOWERS) {
    if (f.x < view.x0 - 10 || f.x > view.x1 + 10 || f.y < view.y0 - 10 || f.y > view.y1 + 10) continue;
    ctx.fillStyle = flowerColors[f.c];
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(255,170,0,0.9)';
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 0.4, 0, 6.29); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(46, 96, 38, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const t of TUFTS) {
    if (t.x < view.x0 - 10 || t.x > view.x1 + 10 || t.y < view.y0 - 10 || t.y > view.y1 + 10) continue;
    const s = 7 * t.s;
    ctx.moveTo(t.x - s * 0.5, t.y);
    ctx.lineTo(t.x - s * 0.2, t.y - s);
    ctx.moveTo(t.x, t.y);
    ctx.lineTo(t.x + Math.cos(t.a) * s * 0.3, t.y - s * 1.15);
    ctx.moveTo(t.x + s * 0.5, t.y);
    ctx.lineTo(t.x + s * 0.75, t.y - s * 0.9);
  }
  ctx.stroke();

  // Sunflowers: brown heart, golden petals — the speedway's namesake.
  for (const s of SUNFLOWERS) {
    if (s.x < view.x0 - 24 || s.x > view.x1 + 24 || s.y < view.y0 - 24 || s.y > view.y1 + 24) continue;
    ctx.fillStyle = 'rgba(30,70,30,0.35)';
    ctx.beginPath(); ctx.ellipse(s.x + 3, s.y + 5, s.r * 0.9, s.r * 0.45, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#f7b731';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283 + s.seed;
      ctx.beginPath();
      ctx.ellipse(s.x + Math.cos(a) * s.r * 0.72, s.y + Math.sin(a) * s.r * 0.72, s.r * 0.5, s.r * 0.26, a, 0, 6.29);
      ctx.fill();
    }
    ctx.fillStyle = '#6b4423';
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 0.52, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#8a5a2b';
    ctx.beginPath(); ctx.arc(s.x - s.r * 0.15, s.y - s.r * 0.15, s.r * 0.3, 0, 6.29); ctx.fill();
  }

  for (const rock of ROCKS) {
    if (rock.x < view.x0 - 40 || rock.x > view.x1 + 40 || rock.y < view.y0 - 40 || rock.y > view.y1 + 40) continue;
    ctx.fillStyle = 'rgba(40,60,40,0.3)';
    ctx.beginPath(); ctx.ellipse(rock.x + 5, rock.y + rock.r * 0.55, rock.r, rock.r * 0.4, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#9aa3a7';
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 6.283 + rock.seed;
      const rad = rock.r * (0.75 + 0.3 * Math.sin(rock.seed * 7 + i * 2.4));
      const px = rock.x + Math.cos(a) * rad, py = rock.y + Math.sin(a) * rad * 0.82;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.ellipse(rock.x - rock.r * 0.3, rock.y - rock.r * 0.3, rock.r * 0.42, rock.r * 0.24, -0.6, 0, 6.29); ctx.fill();
  }
}

function trackPath(ctx) {
  ctx.beginPath();
  const step = 3;
  for (let i = 0; i < CENTERLINE.length; i += step) {
    const p = CENTERLINE[i];
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
}

function drawTrack(ctx, view, time) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Soft shadow the ribbon casts on the grass.
  ctx.save();
  ctx.translate(7, 10);
  trackPath(ctx);
  ctx.strokeStyle = 'rgba(34, 70, 30, 0.35)';
  ctx.lineWidth = TRACK_WIDTH + 30;
  ctx.stroke();
  ctx.restore();
  // Red-and-white kerbs: two dashed strokes peeking out from under asphalt.
  trackPath(ctx);
  ctx.strokeStyle = '#d64541';
  ctx.lineWidth = TRACK_WIDTH + 26;
  ctx.stroke();
  trackPath(ctx);
  ctx.strokeStyle = '#f4f1e8';
  ctx.setLineDash([52, 52]);
  ctx.stroke();
  ctx.setLineDash([]);
  // Asphalt with a slightly lighter racing surface in the middle.
  trackPath(ctx);
  ctx.strokeStyle = '#454a52';
  ctx.lineWidth = TRACK_WIDTH;
  ctx.stroke();
  trackPath(ctx);
  ctx.strokeStyle = '#4e545e';
  ctx.lineWidth = TRACK_WIDTH - 34;
  ctx.stroke();
  // Edge lines.
  for (const off of [TRACK_WIDTH / 2 - 7, -(TRACK_WIDTH / 2 - 7)]) {
    ctx.beginPath();
    for (let i = 0; i < CENTERLINE.length; i += 3) {
      const p = CENTERLINE[i];
      const x = p.x + p.nx * off, y = p.y + p.ny * off;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  // Center dashes.
  trackPath(ctx);
  ctx.strokeStyle = 'rgba(255, 224, 130, 0.5)';
  ctx.lineWidth = 5;
  ctx.setLineDash([34, 44]);
  ctx.stroke();
  ctx.setLineDash([]);

  for (const sp of SPECKLES) {
    if (sp.x < view.x0 || sp.x > view.x1 || sp.y < view.y0 || sp.y > view.y1) continue;
    ctx.fillStyle = sp.light ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.14)';
    ctx.beginPath(); ctx.arc(sp.x, sp.y, sp.r, 0, 6.29); ctx.fill();
  }

  drawStartLine(ctx);
  drawGridSlots(ctx);
  drawGrandstand(ctx, time);
}

function drawStartLine(ctx) {
  const p = pointAt(0, 0);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  const cols = 8, rows = 2, cell = TRACK_WIDTH / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#20242a' : '#f7f7f2';
      ctx.fillRect(-cell * 0.5 + r * cell * 0.5, -TRACK_WIDTH / 2 + c * cell, cell * 0.5, cell);
    }
  }
  ctx.restore();
  // Start gantry: two posts and a banner over the line.
  const left = pointAt(0, TRACK_WIDTH / 2 + 34);
  const right = pointAt(0, -(TRACK_WIDTH / 2 + 34));
  ctx.strokeStyle = '#5b4a36';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(left.x, left.y); ctx.lineTo(right.x, right.y);
  ctx.stroke();
  for (const post of [left, right]) {
    ctx.fillStyle = '#7a5c3e';
    ctx.beginPath(); ctx.arc(post.x, post.y, 13, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#97744c';
    ctx.beginPath(); ctx.arc(post.x - 3, post.y - 3, 7, 0, 6.29); ctx.fill();
  }
  const mid = pointAt(0, 0);
  ctx.save();
  ctx.translate(mid.x, mid.y);
  ctx.rotate(mid.angle + Math.PI / 2);
  ctx.fillStyle = '#fff8e6';
  rr(ctx, -118, -21, 236, 42, 10);
  ctx.fill();
  ctx.strokeStyle = '#e0a100';
  ctx.lineWidth = 3;
  ctx.stroke();
  text(ctx, 'SUNPETAL SPEEDWAY', 0, 1, 21, '#7a4a00', 'center', 800);
  ctx.restore();
}

function drawGridSlots(ctx) {
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 3.5;
  for (let slot = 0; slot < 8; slot++) {
    const row = Math.floor(slot / 2), col = slot % 2;
    const p = pointAt(-70 - row * 86, col === 0 ? -40 : 40);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.strokeRect(-30, -24, 60, 48);
    ctx.restore();
  }
}

function drawGrandstand(ctx, time) {
  // A little wooden stand and bunting on the infield side of the start.
  const base = pointAt(-40, TRACK_WIDTH / 2 + 120);
  ctx.save();
  ctx.translate(base.x, base.y);
  ctx.rotate(base.angle);
  ctx.fillStyle = 'rgba(34,70,30,0.3)';
  rr(ctx, -118, -34, 250, 84, 10); ctx.fill();
  for (let row = 0; row < 3; row++) {
    ctx.fillStyle = ['#b08968', '#9c6644', '#7f5539'][row];
    rr(ctx, -126, -46 + row * 26, 252, 24, 6); ctx.fill();
    for (let i = 0; i < 13; i++) {
      const bob = Math.sin(time * 5 + i * 1.3 + row * 2) * 2.2;
      const colors = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#f4f1de'];
      ctx.fillStyle = colors[(i + row * 2) % colors.length];
      ctx.beginPath();
      ctx.arc(-112 + i * 19, -34 + row * 26 + bob, 6.5, 0, 6.29);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#6f4e2e';
  rr(ctx, -136, -66, 272, 14, 6); ctx.fill();
  ctx.restore();
}

function drawTreeCanopies(ctx, view, time) {
  const sorted = TREES
    .filter((t) => t.x > view.x0 - 90 && t.x < view.x1 + 90 && t.y > view.y0 - 90 && t.y < view.y1 + 90)
    .sort((a, b) => a.y - b.y);
  for (const tree of sorted) {
    const sway = Math.sin(time * 0.9 + tree.seed * 3) * 1.6;
    ctx.fillStyle = 'rgba(30,64,28,0.32)';
    ctx.beginPath();
    ctx.ellipse(tree.x + tree.r * 0.32, tree.y + tree.r * 0.42, tree.r * 0.95, tree.r * 0.5, 0.3, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = '#6f4e2e';
    ctx.beginPath(); ctx.arc(tree.x, tree.y, 9, 0, 6.29); ctx.fill();
    if (tree.pine) {
      const greens = ['#2d6a4f', '#35855f', '#40916c'];
      for (let layer = 0; layer < 3; layer++) {
        const r = tree.r * (1 - layer * 0.26);
        ctx.fillStyle = greens[layer];
        ctx.beginPath();
        ctx.arc(tree.x + sway * layer * 0.4, tree.y - layer * tree.r * 0.34, r * 0.78, 0, 6.29);
        ctx.fill();
      }
    } else {
      const base = tree.hue < 0.18 ? '#74a12e' : tree.hue < 0.3 ? '#5b8c5a' : '#3e7d44';
      const light = tree.hue < 0.18 ? '#95c24a' : '#57a05a';
      ctx.fillStyle = base;
      for (let i = 0; i < 5; i++) {
        const a = tree.seed + (i / 5) * 6.283;
        ctx.beginPath();
        ctx.arc(tree.x + Math.cos(a) * tree.r * 0.42 + sway, tree.y + Math.sin(a) * tree.r * 0.36, tree.r * 0.58, 0, 6.29);
        ctx.fill();
      }
      ctx.fillStyle = light;
      ctx.beginPath();
      ctx.arc(tree.x - tree.r * 0.22 + sway, tree.y - tree.r * 0.26, tree.r * 0.52, 0, 6.29);
      ctx.fill();
      if (tree.hue > 0.86) { // a few blossom trees
        ctx.fillStyle = 'rgba(255,183,213,0.85)';
        for (let i = 0; i < 9; i++) {
          const a = tree.seed * 3 + i * 2.4;
          ctx.beginPath();
          ctx.arc(tree.x + Math.cos(a) * tree.r * 0.55, tree.y + Math.sin(a) * tree.r * 0.45, 4.5, 0, 6.29);
          ctx.fill();
        }
      }
    }
  }
}

function drawCratesAndPads(ctx, state, view, time) {
  for (const pad of state.pads) {
    if (pad.x < view.x0 - 80 || pad.x > view.x1 + 80 || pad.y < view.y0 - 80 || pad.y > view.y1 + 80) continue;
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    const pulse = 0.75 + Math.sin(time * 6) * 0.25;
    ctx.fillStyle = `rgba(255, 159, 28, ${0.28 * pulse})`;
    rr(ctx, -46, -58, 92, 116, 14); ctx.fill();
    ctx.strokeStyle = '#ffb703';
    ctx.lineWidth = 4;
    for (let i = 0; i < 3; i++) {
      const x = -28 + i * 28;
      ctx.beginPath();
      ctx.moveTo(x, -34); ctx.lineTo(x + 20, 0); ctx.lineTo(x, 34);
      ctx.stroke();
    }
    ctx.restore();
  }
  for (const crate of state.crates) {
    if (!crate.active) continue;
    if (crate.x < view.x0 - 60 || crate.x > view.x1 + 60 || crate.y < view.y0 - 60 || crate.y > view.y1 + 60) continue;
    const bob = Math.sin(time * 3.2 + crate.phase) * 4;
    ctx.fillStyle = 'rgba(30,50,30,0.35)';
    ctx.beginPath(); ctx.ellipse(crate.x, crate.y + 20, 22, 8, 0, 0, 6.29); ctx.fill();
    ctx.save();
    ctx.translate(crate.x, crate.y + bob);
    ctx.rotate(Math.sin(time * 1.8 + crate.phase) * 0.16);
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
    glow.addColorStop(0, 'rgba(255,228,94,0.55)');
    glow.addColorStop(1, 'rgba(255,228,94,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, 46, 0, 6.29); ctx.fill();
    const grad = ctx.createLinearGradient(-20, -20, 20, 20);
    grad.addColorStop(0, '#ffe45e');
    grad.addColorStop(0.55, '#ffb703');
    grad.addColorStop(1, '#fb8500');
    ctx.fillStyle = grad;
    rr(ctx, -21, -21, 42, 42, 9); ctx.fill();
    ctx.strokeStyle = '#fff3d6';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Sun emblem on the crate.
    ctx.fillStyle = '#fff8e6';
    ctx.beginPath(); ctx.arc(0, 0, 8, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#fff8e6';
    ctx.lineWidth = 3.4;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283 + time * 0.8;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 11, Math.sin(a) * 11);
      ctx.lineTo(Math.cos(a) * 16, Math.sin(a) * 16);
      ctx.stroke();
    }
    ctx.restore();
  }
  for (const hazard of state.hazards) {
    if (hazard.x < view.x0 - 40 || hazard.x > view.x1 + 40 || hazard.y < view.y0 - 40 || hazard.y > view.y1 + 40) continue;
    ctx.fillStyle = 'rgba(30,50,30,0.3)';
    ctx.beginPath(); ctx.ellipse(hazard.x + 2, hazard.y + 6, 17, 7, 0, 0, 6.29); ctx.fill();
    // Melon rind: green crescent with pale flesh.
    ctx.fillStyle = '#2d9d4e';
    ctx.beginPath(); ctx.arc(hazard.x, hazard.y, 16, 0.25, Math.PI - 0.25); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e9f7c9';
    ctx.beginPath(); ctx.arc(hazard.x, hazard.y - 1, 12.5, 0.3, Math.PI - 0.3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff8fa3';
    ctx.beginPath(); ctx.arc(hazard.x, hazard.y - 2, 9, 0.35, Math.PI - 0.35); ctx.closePath(); ctx.fill();
  }
}

function drawKart(ctx, kart, time) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Shadow.
  ctx.fillStyle = 'rgba(20, 40, 24, 0.38)';
  ctx.beginPath(); ctx.ellipse(5, 9, 34, 19, kart.angle, 0, 6.29); ctx.fill();
  ctx.rotate(kart.angle);

  // Wheels.
  const wheel = (x, y, steer) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(steer);
    ctx.fillStyle = '#1d2126';
    rr(ctx, -10, -6, 20, 12, 5); ctx.fill();
    ctx.fillStyle = '#454b54';
    rr(ctx, -6, -3.5, 12, 7, 3); ctx.fill();
    ctx.restore();
  };
  wheel(19, -21, kart.steerVis * 0.42);
  wheel(19, 21, kart.steerVis * 0.42);
  wheel(-19, -22, 0);
  wheel(-19, 22, 0);

  // Body: nose cone, side pods, seat back, spoiler.
  ctx.fillStyle = kart.body;
  ctx.beginPath();
  ctx.moveTo(34, 0);
  ctx.quadraticCurveTo(30, -13, 12, -15);
  ctx.lineTo(-16, -17);
  ctx.quadraticCurveTo(-30, -16, -30, -6);
  ctx.lineTo(-30, 6);
  ctx.quadraticCurveTo(-30, 16, -16, 17);
  ctx.lineTo(12, 15);
  ctx.quadraticCurveTo(30, 13, 34, 0);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = kart.trim;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Racing stripe down the nose.
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.beginPath();
  ctx.moveTo(33, 0); ctx.lineTo(10, -5); ctx.lineTo(10, 5); ctx.closePath(); ctx.fill();
  // Side pods.
  ctx.fillStyle = kart.trim;
  rr(ctx, -14, -21, 30, 9, 4); ctx.fill();
  rr(ctx, -14, 12, 30, 9, 4); ctx.fill();
  // Spoiler.
  ctx.fillStyle = kart.trim;
  rr(ctx, -37, -20, 9, 40, 4); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  rr(ctx, -35.5, -17, 3, 34, 1.5); ctx.fill();
  // Seat + driver.
  ctx.fillStyle = '#2b2f36';
  rr(ctx, -20, -12, 24, 24, 8); ctx.fill();
  ctx.fillStyle = kart.trim; // racing suit shoulders
  ctx.beginPath(); ctx.ellipse(-8, 0, 11, 13, 0, 0, 6.29); ctx.fill();
  // Arms to the wheel.
  ctx.strokeStyle = kart.trim;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-6, -9); ctx.lineTo(7, -7);
  ctx.moveTo(-6, 9); ctx.lineTo(7, 7);
  ctx.stroke();
  // Steering wheel.
  ctx.strokeStyle = '#1d2126';
  ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.ellipse(9, 0, 4.5, 9, 0, 0, 6.29); ctx.stroke();
  // Helmet with a stripe and visor.
  ctx.fillStyle = kart.helmet;
  ctx.beginPath(); ctx.arc(-7, 0, 11.5, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = kart.body;
  ctx.beginPath(); ctx.ellipse(-7, 0, 11.5, 4.6, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#22303c';
  ctx.beginPath(); ctx.ellipse(1.5, 0, 4.6, 7.6, 0, -1.25, 1.25); ctx.closePath(); ctx.fill();

  if (kart.boost > 0) {
    const flicker = 0.75 + Math.random() * 0.5;
    const flame = ctx.createLinearGradient(-34, 0, -34 - 38 * flicker, 0);
    flame.addColorStop(0, 'rgba(255,255,240,0.95)');
    flame.addColorStop(0.35, kart.burningNitro ? 'rgba(76,201,240,0.9)' : 'rgba(255,183,3,0.9)');
    flame.addColorStop(1, 'rgba(251,133,0,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-33, -8);
    ctx.quadraticCurveTo(-34 - 26 * flicker, 0, -33, 8);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();

  // Bubble shield.
  if (kart.shield > 0) {
    const pulse = 1 + Math.sin(time * 5 + kart.index) * 0.045;
    ctx.fillStyle = 'rgba(140, 220, 255, 0.20)';
    ctx.strokeStyle = 'rgba(190, 240, 255, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(kart.x, kart.y, 44 * pulse, 0, 6.29); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.arc(kart.x, kart.y, 38 * pulse, -2.4, -1.5); ctx.stroke();
  }
  // Spin stars.
  if (kart.spin > 0) {
    for (let i = 0; i < 3; i++) {
      const a = time * 7 + (i / 3) * 6.283;
      const sx = kart.x + Math.cos(a) * 24, sy = kart.y - 26 + Math.sin(a) * 7;
      ctx.fillStyle = '#ffe45e';
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const rad = k % 2 ? 3 : 7;
        const aa = (k / 10) * 6.283 - Math.PI / 2;
        const px = sx + Math.cos(aa) * rad, py = sy + Math.sin(aa) * rad;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
    }
  }
  // Name plate.
  const label = kart.isPlayer ? 'YOU' : kart.name.toUpperCase();
  ctx.font = `800 13px ${FONT}`;
  const w = ctx.measureText(label).width + 16;
  ctx.fillStyle = kart.isPlayer ? 'rgba(255,183,3,0.92)' : 'rgba(18,32,24,0.62)';
  rr(ctx, kart.x - w / 2, kart.y - 58, w, 20, 10);
  ctx.fill();
  text(ctx, label, kart.x, kart.y - 47.5, 13, kart.isPlayer ? '#5c3a00' : '#ffffff', 'center', 800);
  if (kart.isPlayer) {
    const bounce = Math.sin(time * 5) * 4;
    ctx.fillStyle = '#ffb703';
    ctx.beginPath();
    ctx.moveTo(kart.x - 9, kart.y - 76 + bounce);
    ctx.lineTo(kart.x + 9, kart.y - 76 + bounce);
    ctx.lineTo(kart.x, kart.y - 63 + bounce);
    ctx.closePath(); ctx.fill();
  }
}

// ---- HUD -------------------------------------------------------------------

function drawItemIcon(ctx, item, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  const s = size / 44;
  ctx.scale(s, s);
  if (item === 'boost') {
    ctx.fillStyle = '#ffb703';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * 13, Math.sin(a) * 13, 8, 4.4, a, 0, 6.29);
      ctx.fill();
    }
    ctx.fillStyle = '#7a4a00';
    ctx.beginPath(); ctx.arc(0, 0, 9, 0, 6.29); ctx.fill();
  } else if (item === 'shield') {
    ctx.fillStyle = 'rgba(140,220,255,0.35)';
    ctx.strokeStyle = '#aee6ff';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(0, 0, 17, 0, 6.29); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, 0, 13, -2.4, -1.4); ctx.stroke();
  } else if (item === 'rind') {
    ctx.fillStyle = '#2d9d4e';
    ctx.beginPath(); ctx.arc(0, 4, 18, 0.2, Math.PI - 0.2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e9f7c9';
    ctx.beginPath(); ctx.arc(0, 3, 14, 0.25, Math.PI - 0.25); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff8fa3';
    ctx.beginPath(); ctx.arc(0, 2, 10, 0.3, Math.PI - 0.3); ctx.closePath(); ctx.fill();
  } else if (item === 'gust') {
    ctx.strokeStyle = '#cfe8ff';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    for (const [yy, len] of [[-11, 26], [0, 34], [11, 22]]) {
      ctx.beginPath();
      ctx.moveTo(-16, yy);
      ctx.quadraticCurveTo(2, yy - 6, len - 16, yy);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(-20, -7); ctx.lineTo(-9, 0); ctx.lineTo(-20, 7); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawMinimap(ctx, state, x, y, w, h) {
  panel(ctx, x, y, w, h, 14);
  const pad = 14;
  const sx = (w - pad * 2) / WORLD.w, sy = (h - pad * 2) / WORLD.h;
  const scale = Math.min(sx, sy);
  const ox = x + (w - WORLD.w * scale) / 2, oy = y + (h - WORLD.h * scale) / 2;
  ctx.beginPath();
  for (let i = 0; i < CENTERLINE.length; i += 6) {
    const p = CENTERLINE[i];
    const px = ox + p.x * scale, py = oy + p.y * scale;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#3d4a42';
  ctx.lineWidth = 4.5;
  ctx.stroke();
  // Start tick.
  const start = pointAt(0, 0);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(ox + start.x * scale - 2, oy + start.y * scale - 6, 4, 12);
  for (const kart of state.karts) {
    if (kart.isPlayer) continue;
    ctx.fillStyle = kart.body;
    ctx.beginPath(); ctx.arc(ox + kart.x * scale, oy + kart.y * scale, 4.6, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 1.4; ctx.stroke();
  }
  const p = state.player;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(ox + p.x * scale, oy + p.y * scale, 7, 0, 6.29); ctx.fill();
  ctx.fillStyle = p.body;
  ctx.beginPath(); ctx.arc(ox + p.x * scale, oy + p.y * scale, 4.8, 0, 6.29); ctx.fill();
}

function drawHUD(ctx, W, H, state, ui) {
  const player = state.player;
  // Position + lap, top left.
  panel(ctx, 18, 16, 196, 96);
  text(ctx, ordinal(player.position), 36, 52, 46, '#ffd166', 'left', 900);
  text(ctx, `/ ${state.karts.length}`, 118, 60, 20, 'rgba(255,255,255,0.75)', 'left', 700);
  text(ctx, `LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 36, 92, 21, '#ffffff', 'left', 800);
  // Standings, left under the position panel.
  const ranked = [...state.karts].sort((a, b) => a.position - b.position);
  panel(ctx, 18, 124, 168, 30 + ranked.length * 27);
  text(ctx, 'STANDINGS', 34, 142, 13, 'rgba(255,255,255,0.65)', 'left', 800);
  ranked.forEach((kart, i) => {
    const y = 168 + i * 27;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,183,3,0.22)';
      rr(ctx, 26, y - 12, 152, 24, 7); ctx.fill();
    }
    text(ctx, `${i + 1}`, 38, y, 15, kart.isPlayer ? '#ffd166' : 'rgba(255,255,255,0.8)', 'center', 800);
    ctx.fillStyle = kart.body;
    ctx.beginPath(); ctx.arc(58, y, 7, 0, 6.29); ctx.fill();
    text(ctx, kart.isPlayer ? 'You' : kart.name, 74, y, 15.5, kart.isPlayer ? '#ffe9a8' : '#ffffff', 'left', kart.isPlayer ? 800 : 600);
    if (kart.finished) text(ctx, 'FIN', 172, y, 11, '#06d6a0', 'right', 800);
  });

  // Race clock + best lap, top center.
  panel(ctx, W / 2 - 118, 16, 236, 58);
  text(ctx, state.phase === 'countdown' ? '0:00.0' : formatTime(state.time), W / 2, 38, 27, '#ffffff', 'center', 800);
  const lapInfo = player.bestLap
    ? `best lap ${formatTime(player.bestLap)}`
    : player.lastLap ? `last lap ${formatTime(player.lastLap)}` : '3 laps · first across wins';
  text(ctx, lapInfo, W / 2, 62, 13.5, 'rgba(255,255,255,0.7)', 'center', 600);

  // Minimap, top right.
  drawMinimap(ctx, state, W - 238, 16, 220, 158);

  // Speed + nitro, bottom right.
  const speed = Math.hypot(player.vx, player.vy);
  const kmh = Math.round(speed * 0.24);
  panel(ctx, W - 238, H - 118, 220, 100);
  text(ctx, `${kmh}`, W - 118, H - 82, 44, player.boost > 0 ? '#ffd166' : '#ffffff', 'right', 900);
  text(ctx, 'km/h', W - 108, H - 70, 15, 'rgba(255,255,255,0.7)', 'left', 700);
  text(ctx, 'NITRO', W - 222, H - 40, 12, 'rgba(255,255,255,0.65)', 'left', 800);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  rr(ctx, W - 168, H - 47, 132, 13, 6); ctx.fill();
  const nitroGrad = ctx.createLinearGradient(W - 168, 0, W - 36, 0);
  nitroGrad.addColorStop(0, '#4cc9f0');
  nitroGrad.addColorStop(1, '#4361ee');
  ctx.fillStyle = nitroGrad;
  if (player.nitro > 0.01) { rr(ctx, W - 168, H - 47, 132 * player.nitro, 13, 6); ctx.fill(); }
  text(ctx, 'hold SHIFT', W - 222, H - 24, 11, 'rgba(255,255,255,0.5)', 'left', 600);

  // Item slot, bottom left.
  panel(ctx, 18, H - 118, 232, 100);
  ctx.strokeStyle = player.item ? '#ffd166' : 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2.5;
  rr(ctx, 34, H - 102, 68, 68, 13); ctx.stroke();
  if (player.item) {
    drawItemIcon(ctx, player.item, 68, H - 68, 52);
    text(ctx, ITEMS[player.item].name, 116, H - 84, 16.5, '#ffe9a8', 'left', 800);
    text(ctx, 'press SPACE', 116, H - 60, 13, 'rgba(255,255,255,0.75)', 'left', 700);
  } else {
    text(ctx, '?', 68, H - 67, 34, 'rgba(255,255,255,0.35)', 'center', 800);
    text(ctx, 'No item', 116, H - 84, 16.5, 'rgba(255,255,255,0.8)', 'left', 700);
    text(ctx, 'grab a sun crate', 116, H - 60, 13, 'rgba(255,255,255,0.6)', 'left', 600);
  }
  if (player.shield > 0) text(ctx, 'SHIELD UP', 34, H - 24, 12, '#aee6ff', 'left', 800);
  else if (player.drifting) {
    const charge = clamp(player.driftCharge / 1.2, 0, 1);
    text(ctx, charge >= 1 ? 'DRIFT MAX — RELEASE!' : 'DRIFTING…', 34, H - 24, 12,
      charge >= 1 ? '#ffb703' : '#4cc9f0', 'left', 800);
  }

  // Mute / pause hints.
  text(ctx, ui.muted ? 'M sound off' : 'M sound on', W - 24, H - 138, 12.5, 'rgba(255,255,255,0.55)', 'right', 600);

  if (player.wrongWay && state.phase === 'racing') {
    const blink = Math.sin(ui.now * 9) > -0.2;
    if (blink) {
      panel(ctx, W / 2 - 130, 92, 260, 52);
      text(ctx, 'WRONG WAY!', W / 2, 119, 26, '#ff6b6b', 'center', 900);
    }
  }
  if (state.bannerTimer > 0 && state.banner) {
    const scale = 1 + Math.max(0, state.bannerTimer - 1.9) * 0.6;
    ctx.save();
    ctx.translate(W / 2, H * 0.3);
    ctx.scale(scale, scale);
    ctx.font = `900 64px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(60, 35, 0, 0.85)';
    ctx.strokeText(state.banner, 0, 0);
    ctx.fillStyle = state.banner === 'GO!' ? '#06d6a0' : '#ffd166';
    ctx.fillText(state.banner, 0, 0);
    ctx.restore();
  }
  if (state.phase === 'countdown') {
    const n = Math.ceil(state.countdown - 0.6);
    if (n >= 1 && n <= 3) {
      const frac = (state.countdown - 0.6) - (n - 1);
      const scale = 1.5 - frac * 0.5;
      ctx.save();
      ctx.translate(W / 2, H * 0.34);
      ctx.scale(scale, scale);
      ctx.font = `900 120px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 14;
      ctx.strokeStyle = 'rgba(60,35,0,0.85)';
      ctx.strokeText(`${n}`, 0, 0);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${n}`, 0, 0);
      ctx.restore();
      text(ctx, 'Get ready… hold W to rev, drift with CTRL', W / 2, H * 0.34 + 92, 19,
        'rgba(255,255,255,0.92)', 'center', 700);
    }
  }
}

// ---- screens ---------------------------------------------------------------

export function drawTitle(ctx, W, H, state, ui) {
  // Whole-circuit backdrop, karts waiting on the grid.
  const scale = Math.min(W / WORLD.w, H / WORLD.h) * 1.04;
  ctx.fillStyle = '#69a84f';
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(scale, scale);
  ctx.translate(-WORLD.w / 2, -WORLD.h / 2);
  const view = { x0: 0, y0: 0, x1: WORLD.w, y1: WORLD.h, w: WORLD.w, h: WORLD.h, cx: WORLD.w / 2, cy: WORLD.h / 2 };
  drawMeadow(ctx, view);
  drawTrack(ctx, view, ui.now);
  drawCratesAndPads(ctx, state, view, ui.now);
  for (const kart of state.karts) drawKart(ctx, kart, ui.now);
  drawTreeCanopies(ctx, view, ui.now);
  ctx.restore();

  ctx.fillStyle = 'rgba(16, 34, 22, 0.45)';
  ctx.fillRect(0, 0, W, H);

  const cx = W / 2;
  // Sun badge behind the title.
  ctx.save();
  ctx.translate(cx, 118);
  ctx.fillStyle = '#ffb703';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.283 + ui.now * 0.15;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * 52, Math.sin(a) * 52, 22, 10, a, 0, 6.29);
    ctx.fill();
  }
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(0, 0, 46, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#7a4a00';
  ctx.beginPath(); ctx.arc(0, 0, 27, 0, 6.29); ctx.fill();
  ctx.restore();

  ctx.font = `900 74px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(60,35,0,0.9)';
  ctx.strokeText('SUNPETAL SPEEDWAY', cx, 218);
  const grad = ctx.createLinearGradient(0, 180, 0, 256);
  grad.addColorStop(0, '#fff3d6');
  grad.addColorStop(0.55, '#ffd166');
  grad.addColorStop(1, '#fb8500');
  ctx.fillStyle = grad;
  ctx.fillText('SUNPETAL SPEEDWAY', cx, 218);
  text(ctx, 'Eight karts · three laps · one very smug sunflower field', cx, 272, 21, '#ffffff', 'center', 700);

  // Controls card.
  const cardW = 640, cardX = cx - cardW / 2, cardY = 308;
  panel(ctx, cardX, cardY, cardW, 196, 18);
  const rows = [
    ['W / ↑', 'accelerate', 'S / ↓', 'brake & reverse'],
    ['A D / ← →', 'steer (or hold mouse)', 'CTRL / C', 'drift, release = boost'],
    ['SHIFT', 'burn nitro', 'SPACE / E', 'use item'],
    ['P', 'pause', 'M', 'mute',],
  ];
  rows.forEach((row, i) => {
    const y = cardY + 36 + i * 42;
    text(ctx, row[0], cardX + 34, y, 17, '#ffd166', 'left', 800);
    text(ctx, row[1], cardX + 150, y, 16, '#ffffff', 'left', 600);
    text(ctx, row[2], cardX + 356, y, 17, '#ffd166', 'left', 800);
    text(ctx, row[3], cardX + 472, y, 16, '#ffffff', 'left', 600);
  });

  // Item legend.
  const legendY = cardY + 228;
  const keys = Object.keys(ITEMS);
  keys.forEach((key, i) => {
    const x = cx - 330 + i * 220;
    panel(ctx, x - 102, legendY - 30, 204, 62, 14);
    drawItemIcon(ctx, key, x - 66, legendY + 1, 44);
    text(ctx, ITEMS[key].name, x - 36, legendY + 1, 16.5, '#ffffff', 'left', 800);
  });

  // Start button (ui registers its rect for mouse clicks).
  const bw = 320, bh = 68, bx = cx - bw / 2, by = H - 118;
  ui.buttons = [{ id: 'start', x: bx, y: by, w: bw, h: bh }];
  const hover = ui.mouse.x >= bx && ui.mouse.x <= bx + bw && ui.mouse.y >= by && ui.mouse.y <= by + bh;
  const btnGrad = ctx.createLinearGradient(0, by, 0, by + bh);
  btnGrad.addColorStop(0, hover ? '#ffc93c' : '#ffb703');
  btnGrad.addColorStop(1, hover ? '#fb8500' : '#f48c06');
  ctx.fillStyle = btnGrad;
  rr(ctx, bx, by, bw, bh, 34); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3; ctx.stroke();
  text(ctx, 'START RACE', cx, by + bh / 2 + 1, 29, '#5c3a00', 'center', 900);
  text(ctx, 'or press Enter', cx, by + bh + 22, 14, 'rgba(255,255,255,0.75)', 'center', 600);
}

export function drawResults(ctx, W, H, state, ui) {
  const results = state.results || [];
  const playerResult = results.find((r) => r.isPlayer);
  ctx.fillStyle = 'rgba(14, 28, 20, 0.55)';
  ctx.fillRect(0, 0, W, H);
  const pw = 620, ph = 150 + results.length * 46 + 96;
  const px = W / 2 - pw / 2, py = H / 2 - ph / 2;
  panel(ctx, px, py, pw, ph, 22);
  const headline = playerResult && playerResult.position === 1
    ? 'YOU WIN THE SUNPETAL CUP!'
    : `You finished ${playerResult ? ordinal(playerResult.position) : ''}`;
  text(ctx, headline, W / 2, py + 52, 36, '#ffd166', 'center', 900);
  text(ctx, playerResult && playerResult.position === 1
    ? 'First across the line — the sunflowers approve.'
    : 'The meadow remembers. Run it back?', W / 2, py + 92, 17, 'rgba(255,255,255,0.8)', 'center', 600);

  results.forEach((r, i) => {
    const y = py + 138 + i * 46;
    if (r.isPlayer) {
      ctx.fillStyle = 'rgba(255,183,3,0.22)';
      rr(ctx, px + 26, y - 20, pw - 52, 40, 10); ctx.fill();
    }
    text(ctx, ordinal(r.position), px + 78, y, 21, r.position === 1 ? '#ffd166' : '#ffffff', 'center', 900);
    ctx.fillStyle = r.body;
    ctx.beginPath(); ctx.arc(px + 132, y, 11, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2; ctx.stroke();
    text(ctx, r.isPlayer ? 'You' : r.name, px + 158, y, 20, r.isPlayer ? '#ffe9a8' : '#ffffff', 'left', r.isPlayer ? 800 : 600);
    text(ctx, formatTime(r.time) + (r.projected ? ' *' : ''), px + pw - 190, y, 19, '#ffffff', 'right', 700);
    text(ctx, r.bestLap ? `best ${formatTime(r.bestLap)}` : '', px + pw - 44, y, 15, 'rgba(255,255,255,0.65)', 'right', 600);
  });
  text(ctx, '* projected from race pace', px + 40, py + ph - 78, 12.5, 'rgba(255,255,255,0.5)', 'left', 600);

  const bw = 250, bh = 58, by = py + ph - 72;
  const bx1 = W / 2 - bw - 14, bx2 = W / 2 + 14;
  ui.buttons = [
    { id: 'again', x: bx1, y: by, w: bw, h: bh },
    { id: 'title', x: bx2, y: by, w: bw, h: bh },
  ];
  const drawButton = (x, label, primary) => {
    const hover = ui.mouse.x >= x && ui.mouse.x <= x + bw && ui.mouse.y >= by && ui.mouse.y <= by + bh;
    if (primary) {
      const g = ctx.createLinearGradient(0, by, 0, by + bh);
      g.addColorStop(0, hover ? '#ffc93c' : '#ffb703');
      g.addColorStop(1, '#f48c06');
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = hover ? 'rgba(255,255,255,0.24)' : 'rgba(255,255,255,0.13)';
    }
    rr(ctx, x, by, bw, bh, 29); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2.5; ctx.stroke();
    text(ctx, label, x + bw / 2, by + bh / 2 + 1, 23, primary ? '#5c3a00' : '#ffffff', 'center', 900);
  };
  drawButton(bx1, 'RACE AGAIN', true);
  drawButton(bx2, 'TITLE', false);
}

// ---- frame -----------------------------------------------------------------

export function drawRace(ctx, W, H, state, ui) {
  const player = state.player;
  // Camera: follows the player with lookahead; wider on the grid and at
  // the finish so the whole story fits in frame.
  let zoom = clamp(Math.min(W, H * 1.55) / 1180, 0.55, 1.25);
  if (ui.shot === 'grid') zoom *= 0.62;
  if (state.phase === 'finished') zoom *= 0.85;
  const speed = Math.hypot(player.vx, player.vy);
  zoom *= 1 - clamp(speed - 560, 0, 260) / 260 * 0.07; // pull back a touch at boost speed
  const lookX = player.x + player.vx * 0.32, lookY = player.y + player.vy * 0.32;
  const camX = ui.shot === 'grid' ? player.x + 190 : lookX;
  const camY = ui.shot === 'grid' ? player.y - 60 : lookY;
  const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 26 : 0;
  const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 26 : 0;

  ctx.fillStyle = '#5d9c46';
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2 + shakeX, H / 2 + shakeY);
  ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);
  const view = {
    x0: camX - W / 2 / zoom, x1: camX + W / 2 / zoom,
    y0: camY - H / 2 / zoom, y1: camY + H / 2 / zoom,
    w: W / zoom, h: H / zoom, cx: camX, cy: camY,
  };
  drawMeadow(ctx, view);
  drawTrack(ctx, view, ui.now);
  // Skid marks under the karts.
  ctx.strokeStyle = 'rgba(25,25,28,0.4)';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  for (const skid of state.skids) {
    if (skid.x < view.x0 || skid.x > view.x1 || skid.y < view.y0 || skid.y > view.y1) continue;
    ctx.globalAlpha = clamp(skid.life / 5, 0, 1) * 0.8;
    ctx.beginPath();
    ctx.moveTo(skid.x - Math.cos(skid.angle) * 8, skid.y - Math.sin(skid.angle) * 8);
    ctx.lineTo(skid.x + Math.cos(skid.angle) * 8, skid.y + Math.sin(skid.angle) * 8);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  drawCratesAndPads(ctx, state, view, ui.now);
  const sortedKarts = [...state.karts].sort((a, b) => a.y - b.y);
  for (const kart of sortedKarts) drawKart(ctx, kart, ui.now);
  // Particles over the karts.
  for (const p of state.particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  drawTreeCanopies(ctx, view, ui.now);
  ctx.restore();

  // Speed vignette while boosting.
  if (player.boost > 0 && state.phase === 'racing') {
    const grad = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.36, W / 2, H / 2, Math.max(W, H) * 0.72);
    grad.addColorStop(0, 'rgba(255,183,3,0)');
    grad.addColorStop(1, 'rgba(255,140,0,0.20)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  }

  drawHUD(ctx, W, H, state, ui);
  if (state.phase === 'finished') drawResults(ctx, W, H, state, ui);
  if (ui.paused) {
    ctx.fillStyle = 'rgba(14,28,20,0.55)';
    ctx.fillRect(0, 0, W, H);
    text(ctx, 'PAUSED', W / 2, H / 2 - 30, 56, '#ffffff', 'center', 900);
    text(ctx, 'P or Esc to resume · R to restart', W / 2, H / 2 + 24, 19, 'rgba(255,255,255,0.85)', 'center', 600);
  }
}

export { LAP_LENGTH };
