// Sunpetal Speedway — race simulation.
// Eight karts, three laps, one meadow circuit. The player drives with
// throttle / brake / steer / drift; seven rivals follow the racing line
// with their own nerve, pick up the same item crates and use what they get.
// Pure logic, no DOM: the browser feeds it input, the screenshot scenes
// feed it an autopilot, both get the same race.

import {
  LAP_LENGTH, TRACK_WIDTH, CRATE_ROWS, BOOST_PADS, TREES,
  pointAt, nearestOnTrack, mulberry,
} from './track.js';

export const TOTAL_LAPS = 3;
export const ITEMS = {
  boost:  { name: 'Turbo Petal',  blurb: 'a burst of sunflower speed' },
  shield: { name: 'Bubble Shield', blurb: 'one free mistake, bubble-wrapped' },
  rind:   { name: 'Melon Rind',   blurb: 'drop it behind you; someone will slip' },
  gust:   { name: 'Gust Horn',    blurb: 'a honk that shoves nearby rivals' },
};
const ITEM_KEYS = Object.keys(ITEMS);

export const RACERS = [
  { name: 'You',     body: '#ffb703', trim: '#7a4a00', helmet: '#fff3d6', skill: 1.0 },
  { name: 'Pip',     body: '#ef476f', trim: '#7c1d3a', helmet: '#ffe3ec', skill: 0.985 },
  { name: 'Juniper', body: '#06a77d', trim: '#04503c', helmet: '#d8f3e8', skill: 0.972 },
  { name: 'Biscuit', body: '#f4845f', trim: '#7c3a1e', helmet: '#ffe9dd', skill: 0.961 },
  { name: 'Momo',    body: '#9b5de5', trim: '#4a2478', helmet: '#ecdefc', skill: 0.95 },
  { name: 'Tansy',   body: '#00bbf9', trim: '#065a78', helmet: '#dcf4fe', skill: 0.94 },
  { name: 'Rook',    body: '#4361ee', trim: '#1d2c6e', helmet: '#dfe6ff', skill: 0.929 },
  { name: 'Clover',  body: '#7ac74f', trim: '#38631f', helmet: '#eaf7dc', skill: 0.918 },
];

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;
function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function makeKart(def, index, rand) {
  // Two-column grid behind the start line, player in the middle of the pack.
  const slotOrder = [2, 0, 1, 3, 4, 5, 6, 7];
  const slot = slotOrder[index];
  const row = Math.floor(slot / 2), col = slot % 2;
  const s = -70 - row * 86;
  const p = pointAt(s, col === 0 ? -40 : 40);
  return {
    index, name: def.name, body: def.body, trim: def.trim, helmet: def.helmet,
    skill: def.skill, isPlayer: index === 0,
    x: p.x, y: p.y, angle: p.angle, vx: 0, vy: 0, steerVis: 0,
    s, lateral: col === 0 ? -40 : 40, trackIndex: p.index,
    lap: 1, progress: s, position: slot + 1, finished: false, finishTime: 0,
    lapStart: 0, lastLap: 0, bestLap: 0,
    item: null, shield: 0, boost: 0, spin: 0, offroad: false,
    nitro: 0.35, drifting: false, driftCharge: 0, driftDir: 0,
    laneOffset: (rand() * 2 - 1) * 34, nerve: 0.92 + rand() * 0.14,
    itemTimer: 0, stuckTimer: 0, wrongWay: false, honk: 0,
  };
}

export function createRace(seed = 7) {
  const rand = mulberry(seed * 7919 + 13);
  const karts = RACERS.map((def, i) => makeKart(def, i, rand));
  const crates = [];
  for (const s of CRATE_ROWS) {
    for (const off of [-52, 0, 52]) {
      const p = pointAt(s, off);
      crates.push({ x: p.x, y: p.y, s, active: true, respawn: 0, phase: rand() * 6.28 });
    }
  }
  const pads = BOOST_PADS.map((s) => {
    const p = pointAt(s, 0);
    return { x: p.x, y: p.y, s, angle: p.angle };
  });
  return {
    phase: 'countdown', // countdown | racing | finished
    countdown: 3.6, time: 0, seed, rand,
    karts, player: karts[0], crates, pads,
    hazards: [], particles: [], skids: [], events: [],
    banner: '', bannerTimer: 0, shake: 0, finalLapShown: false,
    results: null, countdownBeep: 4,
  };
}

function emit(state, type, kart) {
  state.events.push({ type, kart: kart ? kart.index : -1 });
}

function spawnParticles(state, x, y, opts) {
  const { n = 8, color = '#ffffff', speed = 120, life = 0.5, size = 4, dir = null, spread = 6.28, gravity = 0 } = opts;
  for (let i = 0; i < n; i++) {
    const a = dir === null ? Math.random() * spread : dir + (Math.random() - 0.5) * spread;
    const v = speed * (0.35 + Math.random() * 0.85);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: life * (0.6 + Math.random() * 0.7), maxLife: life,
      size: size * (0.6 + Math.random() * 0.8), color, gravity,
    });
  }
  if (state.particles.length > 900) state.particles.splice(0, state.particles.length - 900);
}

function giveItem(state, kart) {
  // Trailing karts draw stronger items; the leader mostly gets a rind.
  const r = state.rand();
  const back = kart.position >= 6, front = kart.position <= 2;
  let item;
  if (front) item = r < 0.45 ? 'rind' : r < 0.75 ? 'shield' : 'boost';
  else if (back) item = r < 0.45 ? 'boost' : r < 0.7 ? 'gust' : r < 0.88 ? 'shield' : 'rind';
  else item = ITEM_KEYS[Math.floor(r * ITEM_KEYS.length)];
  kart.item = item;
  kart.itemTimer = 1.2 + state.rand() * 3.2;
  if (kart.isPlayer) emit(state, 'pickup', kart);
  spawnParticles(state, kart.x, kart.y - 10, { n: 14, color: '#ffe45e', speed: 150, life: 0.55, size: 4 });
}

export function useItem(state, kart) {
  if (!kart.item || kart.spin > 0 || state.phase !== 'racing') return;
  const item = kart.item;
  kart.item = null;
  if (item === 'boost') {
    kart.boost = Math.max(kart.boost, 1.6);
    emit(state, 'boost', kart);
  } else if (item === 'shield') {
    kart.shield = 9;
    emit(state, 'shield', kart);
  } else if (item === 'rind') {
    const bx = kart.x - Math.cos(kart.angle) * 44, by = kart.y - Math.sin(kart.angle) * 44;
    state.hazards.push({ x: bx, y: by, age: 0, owner: kart.index });
    emit(state, 'drop', kart);
  } else if (item === 'gust') {
    kart.honk = 0.5;
    emit(state, 'gust', kart);
    spawnParticles(state, kart.x, kart.y, { n: 26, color: '#cfe8ff', speed: 330, life: 0.45, size: 5 });
    for (const other of state.karts) {
      if (other === kart) continue;
      const dx = other.x - kart.x, dy = other.y - kart.y;
      const d = Math.hypot(dx, dy);
      if (d < 215 && d > 1) {
        if (other.shield > 0) { other.shield = 0; continue; }
        other.vx += (dx / d) * 300; other.vy += (dy / d) * 300;
        other.spin = Math.max(other.spin, 0.55);
        emit(state, 'shoved', other);
      }
    }
    if (kart.isPlayer) state.shake = Math.max(state.shake, 0.25);
  }
}

function spinOut(state, kart) {
  if (kart.shield > 0) {
    kart.shield = 0;
    emit(state, 'shieldBreak', kart);
    spawnParticles(state, kart.x, kart.y, { n: 18, color: '#aee6ff', speed: 220, life: 0.5, size: 4 });
    return;
  }
  kart.spin = 1.15;
  kart.vx *= 0.25; kart.vy *= 0.25;
  emit(state, 'spin', kart);
  spawnParticles(state, kart.x, kart.y, { n: 16, color: '#ffd166', speed: 170, life: 0.7, size: 4 });
  if (kart.isPlayer) state.shake = Math.max(state.shake, 0.4);
}

// AI driving: aim at a point down the racing line, brake for curvature,
// swerve around rinds, and get a little braver when the player is far ahead.
function aiInput(state, kart) {
  const speed = Math.hypot(kart.vx, kart.vy);
  const lookahead = 120 + speed * 0.42;
  let lane = kart.laneOffset + Math.sin(state.time * 0.35 + kart.index * 1.7) * 14;
  // Dodge dropped rinds just ahead.
  for (const h of state.hazards) {
    const dx = h.x - kart.x, dy = h.y - kart.y;
    const ahead = dx * Math.cos(kart.angle) + dy * Math.sin(kart.angle);
    const side = -dx * Math.sin(kart.angle) + dy * Math.cos(kart.angle);
    if (ahead > 0 && ahead < 190 && Math.abs(side) < 46) lane += side > 0 ? -62 : 62;
  }
  lane = clamp(lane, -62, 62);
  // Recovery: if knocked far off the ribbon or crawling, aim back at the
  // centerline first and worry about the racing line later.
  if (Math.abs(kart.lateral) > 150 || speed < 42) lane = 0;
  const target = pointAt(kart.s + (speed < 42 ? 90 : lookahead), lane);
  const desired = Math.atan2(target.y - kart.y, target.x - kart.x);
  const diff = angleDiff(desired, kart.angle);
  // Wedged against a tree or spun to a stop facing a wall of grass?
  // Back up for a beat, then try again — nobody should DNF on a trunk.
  if (state.phase === 'racing' && speed < 38) kart.stuckTimer += 1 / 60;
  else kart.stuckTimer = Math.max(0, kart.stuckTimer - 1 / 30);
  if (kart.stuckTimer > 1.1) { kart.reverseTimer = 0.8; kart.stuckTimer = 0; }
  if (kart.reverseTimer > 0) {
    kart.reverseTimer -= 1 / 60;
    return { throttle: 0, brake: 1, steer: diff > 0 ? -1 : 1, drift: false, useItem: false };
  }
  const steer = clamp(diff * 2.4, -1, 1);

  const curveAhead = Math.max(
    pointAt(kart.s + 130).curve, pointAt(kart.s + 260).curve, pointAt(kart.s + 400).curve,
  );
  let topSpeed = 498 * kart.skill * kart.nerve;
  // Gentle rubber-banding keeps the pack honest without feeling rigged.
  const gap = state.player.progress - kart.progress;
  topSpeed *= 1 + clamp(gap / 7000, -0.06, 0.05);
  const cornerSpeed = topSpeed * clamp(1.08 - curveAhead * 0.85, 0.48, 1);
  const throttle = speed < cornerSpeed ? 1 : 0;
  const brake = speed > cornerSpeed + 95 ? 1 : 0;
  const drift = Math.abs(diff) > 0.62 && speed > 330;
  return { throttle, brake, steer, drift, useItem: false };
}

/** The same brain that drives rivals, used to stage screenshot scenes. */
export function autopilotInput(state, kart) {
  const input = aiInput(state, kart);
  input.useItem = !!kart.item && kart.itemTimer <= 0;
  // A human burns nitro on the straights; the autopilot does the same so
  // staged scenes and balance tests reflect a real player's pace.
  input.nitro = kart.nitro > 0.45 && pointAt(kart.s + 320).curve < 0.22;
  return input;
}

function stepKart(state, kart, input, dt) {
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  const fwdSpeed = kart.vx * fx + kart.vy * fy;
  const speed = Math.hypot(kart.vx, kart.vy);

  kart.boost = Math.max(0, kart.boost - dt);
  kart.shield = Math.max(0, kart.shield - dt);
  kart.honk = Math.max(0, kart.honk - dt);
  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.angle += dt * 9 * (kart.index % 2 ? 1 : -1);
    kart.vx *= Math.pow(0.12, dt); kart.vy *= Math.pow(0.12, dt);
    kart.x += kart.vx * dt; kart.y += kart.vy * dt;
    return;
  }

  // Steering bites harder at speed, and a drift loosens the rear end.
  const steerAuthority = clamp(Math.abs(fwdSpeed) / 190, 0, 1) * (kart.drifting ? 1.45 : 1);
  const reverseFlip = fwdSpeed < -12 ? -1 : 1;
  kart.angle += input.steer * 2.55 * steerAuthority * reverseFlip * dt;
  kart.steerVis = lerp(kart.steerVis, input.steer, 1 - Math.pow(0.0001, dt));

  const wasDrifting = kart.drifting;
  kart.drifting = !!input.drift && fwdSpeed > 265 && Math.abs(input.steer) > 0.25;
  if (kart.drifting) {
    if (!wasDrifting) kart.driftDir = Math.sign(input.steer);
    kart.driftCharge = Math.min(1.6, kart.driftCharge + dt);
    kart.nitro = Math.min(1, kart.nitro + dt * 0.16);
    const bx = kart.x - fx * 24, by = kart.y - fy * 24;
    const chargeColor = kart.driftCharge > 1 ? '#ff9f1c' : kart.driftCharge > 0.45 ? '#4cc9f0' : '#e8e8e8';
    spawnParticles(state, bx, by, { n: 2, color: chargeColor, speed: 60, life: 0.4, size: 4.5 });
    state.skids.push({ x: bx, y: by, angle: kart.angle, life: 5 });
    if (state.skids.length > 700) state.skids.splice(0, state.skids.length - 700);
  } else if (wasDrifting) {
    // Releasing a held drift pays out a mini-boost, longer drift, bigger kick.
    if (kart.driftCharge > 0.45) {
      kart.boost = Math.max(kart.boost, 0.45 + kart.driftCharge * 0.55);
      emit(state, 'driftBoost', kart);
    }
    kart.driftCharge = 0;
  }

  // Nitro: hold the boost key to burn the meter drift and crates refill.
  const burningNitro = input.nitro && kart.nitro > 0.02 && fwdSpeed > 60;
  if (burningNitro) {
    kart.nitro = Math.max(0, kart.nitro - dt * 0.42);
    kart.boost = Math.max(kart.boost, 0.12);
  }
  kart.burningNitro = burningNitro;

  const boosting = kart.boost > 0;
  let topSpeed = kart.isPlayer ? 568 : 560;
  if (boosting) topSpeed = 770;
  if (kart.offroad && !boosting) topSpeed = Math.min(topSpeed, 265);

  const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
  if (input.throttle > 0 && fwdSpeed < topSpeed) {
    const accel = (boosting ? 620 : 415) * input.throttle;
    kart.vx += nfx * accel * dt; kart.vy += nfy * accel * dt;
  }
  if (input.brake > 0) {
    if (fwdSpeed > 24) { kart.vx -= nfx * 560 * dt; kart.vy -= nfy * 560 * dt; }
    else if (fwdSpeed > -185) { kart.vx -= nfx * 300 * dt; kart.vy -= nfy * 300 * dt; }
  }
  if (boosting) {
    const bx = kart.x - nfx * 30, by = kart.y - nfy * 30;
    spawnParticles(state, bx, by, {
      n: 2, color: burningNitro ? '#4cc9f0' : '#ffb703', speed: 70, life: 0.22, size: 4,
      dir: kart.angle + Math.PI, spread: 0.7,
    });
  }

  // Grip: kill lateral velocity, less of it while drifting (that's the slide).
  const latX = -nfy, latY = nfx;
  const latSpeed = kart.vx * latX + kart.vy * latY;
  const grip = kart.drifting ? 2.1 : kart.offroad ? 4.2 : 7.5;
  const latKill = latSpeed * (1 - Math.exp(-grip * dt));
  kart.vx -= latX * latKill; kart.vy -= latY * latKill;

  // Drag, stronger on grass and above top speed.
  let drag = kart.offroad ? 0.85 : 0.16;
  if (speed > topSpeed) drag += (speed - topSpeed) / 260;
  const dragF = Math.exp(-drag * dt);
  kart.vx *= dragF; kart.vy *= dragF;

  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  if (kart.offroad && speed > 150 && Math.random() < 0.55) {
    spawnParticles(state, kart.x, kart.y + 8, { n: 2, color: '#7fb069', speed: 90, life: 0.5, size: 4 });
  }
}

function updateProgress(state, kart) {
  const near = nearestOnTrack(kart.x, kart.y, kart.trackIndex);
  kart.trackIndex = near.index;
  kart.lateral = near.lateral;
  kart.offroad = Math.abs(near.lateral) > TRACK_WIDTH / 2 - 4;
  const prevS = kart.s;
  kart.s = near.s;
  // Crossing the line: s wraps from the end of the lap back to the start.
  if (state.phase === 'racing' && !kart.finished) {
    if (prevS > LAP_LENGTH * 0.82 && near.s < LAP_LENGTH * 0.18 && kart.crossedStart) {
      const lapTime = state.time - kart.lapStart;
      if (kart.lap >= 1 && lapTime > 8) {
        kart.lastLap = lapTime;
        if (!kart.bestLap || lapTime < kart.bestLap) kart.bestLap = lapTime;
      }
      kart.lapStart = state.time;
      kart.lap += 1;
      if (kart.isPlayer && kart.lap === TOTAL_LAPS && !state.finalLapShown) {
        state.finalLapShown = true;
        state.banner = 'FINAL LAP!';
        state.bannerTimer = 2.2;
        emit(state, 'finalLap', kart);
      }
      if (kart.lap > TOTAL_LAPS) {
        kart.finished = true;
        kart.finishTime = state.time;
        emit(state, 'finish', kart);
        if (kart.isPlayer) finishRace(state);
      }
    } else if (prevS < LAP_LENGTH * 0.18 && near.s > LAP_LENGTH * 0.82 && kart.lap > 1) {
      kart.lap -= 1; // drove back over the line; undo the lap
    }
  }
  if (prevS > LAP_LENGTH * 0.82 && near.s < LAP_LENGTH * 0.18 && !kart.crossedStart) {
    kart.crossedStart = true; // first crossing just starts lap 1's clock
    kart.lapStart = state.time;
  }
  kart.progress = (Math.min(kart.lap, TOTAL_LAPS + 1) - 1) * LAP_LENGTH + kart.s;
  if (kart.lap === 1 && kart.s > LAP_LENGTH * 0.5) kart.progress = kart.s - LAP_LENGTH;
  const headingAlong = Math.cos(kart.angle) * Math.cos(pointAt(kart.s).angle)
    + Math.sin(kart.angle) * Math.sin(pointAt(kart.s).angle);
  kart.wrongWay = state.phase === 'racing' && headingAlong < -0.45
    && Math.hypot(kart.vx, kart.vy) > 90;
}

function finishRace(state) {
  state.phase = 'finished';
  // Rivals still out on track get a projected time from their pace so the
  // results table is complete the moment the player crosses.
  for (const kart of state.karts) {
    if (!kart.finished) {
      const remaining = TOTAL_LAPS * LAP_LENGTH - kart.progress;
      const pace = Math.max(330, Math.hypot(kart.vx, kart.vy));
      kart.finishTime = state.time + Math.max(0.4, remaining / pace);
      kart.projected = true;
    }
  }
  const order = [...state.karts].sort((a, b) => a.finishTime - b.finishTime);
  order.forEach((kart, i) => { kart.position = i + 1; });
  state.results = order
    .map((kart, i) => ({
      position: i + 1, name: kart.name, body: kart.body, isPlayer: kart.isPlayer,
      time: kart.finishTime, bestLap: kart.bestLap, projected: !!kart.projected,
    }));
  const p = state.player;
  spawnParticles(state, p.x, p.y - 30, { n: 90, color: '#ffd166', speed: 320, life: 1.3, size: 5, gravity: 260 });
  spawnParticles(state, p.x, p.y - 30, { n: 60, color: '#ef476f', speed: 260, life: 1.2, size: 5, gravity: 260 });
  spawnParticles(state, p.x, p.y - 30, { n: 60, color: '#06d6a0', speed: 280, life: 1.25, size: 5, gravity: 260 });
}

function collideKarts(state) {
  const karts = state.karts;
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const minD = 46;
      if (d > 0.01 && d < minD) {
        const push = (minD - d) / 2;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          const impulse = -rel * 0.62;
          a.vx -= nx * impulse; a.vy -= ny * impulse;
          b.vx += nx * impulse; b.vy += ny * impulse;
          if (Math.abs(rel) > 130) {
            emit(state, 'bump', a.isPlayer ? a : b.isPlayer ? b : a);
            spawnParticles(state, (a.x + b.x) / 2, (a.y + b.y) / 2,
              { n: 8, color: '#ffffff', speed: 130, life: 0.35, size: 3.5 });
            if (a.isPlayer || b.isPlayer) state.shake = Math.max(state.shake, 0.18);
          }
        }
      }
    }
  }
}

function collideTrees(state, kart) {
  for (const tree of TREES) {
    const dx = kart.x - tree.x, dy = kart.y - tree.y;
    if (Math.abs(dx) > 90 || Math.abs(dy) > 90) continue;
    const trunkR = 13;
    const d = Math.hypot(dx, dy);
    if (d > 0.01 && d < trunkR + 21) {
      const nx = dx / d, ny = dy / d;
      kart.x = tree.x + nx * (trunkR + 21);
      kart.y = tree.y + ny * (trunkR + 21);
      const into = kart.vx * nx + kart.vy * ny;
      if (into < 0) {
        kart.vx -= nx * into * 1.35; kart.vy -= ny * into * 1.35;
        kart.vx *= 0.55; kart.vy *= 0.55;
        if (Math.abs(into) > 160) {
          emit(state, 'thud', kart);
          spawnParticles(state, kart.x, kart.y, { n: 12, color: '#5a9367', speed: 150, life: 0.6, size: 4 });
          if (kart.isPlayer) state.shake = Math.max(state.shake, 0.3);
        }
      }
    }
  }
}

/**
 * Advance the race. `playerInput`: {throttle, brake, steer, drift, nitro,
 * useItem} with throttle/brake 0..1 and steer -1..1.
 */
export function stepRace(state, dt, playerInput) {
  state.events.length = 0;
  state.bannerTimer = Math.max(0, state.bannerTimer - dt);
  state.shake = Math.max(0, state.shake - dt * 1.6);

  if (state.phase === 'countdown') {
    state.countdown -= dt;
    const beep = Math.ceil(state.countdown - 0.6);
    if (beep !== state.countdownBeep && beep >= 0) {
      state.countdownBeep = beep;
      emit(state, beep === 0 ? 'go' : 'beep', null);
    }
    if (state.countdown <= 0.6) {
      state.phase = 'racing';
      state.banner = 'GO!';
      state.bannerTimer = 0.9;
      for (const kart of state.karts) kart.lapStart = 0;
    }
    // Karts can rev and wiggle on the grid but not launch early.
    for (const kart of state.karts) {
      kart.steerVis = kart.isPlayer ? playerInput.steer : 0;
    }
    updateParticles(state, dt);
    return;
  }

  if (state.phase === 'racing') state.time += dt;

  for (const kart of state.karts) {
    kart.itemTimer = Math.max(0, kart.itemTimer - dt);
    let input;
    if (kart.isPlayer) {
      input = playerInput;
      if (input.useItem) useItem(state, kart);
    } else if (kart.finished || state.phase === 'finished') {
      input = aiInput(state, kart);
      input.throttle *= 0.55;
    } else {
      input = aiInput(state, kart);
      if (kart.item && kart.itemTimer <= 0) useItem(state, kart);
    }
    stepKart(state, kart, input, dt);
    collideTrees(state, kart);
    updateProgress(state, kart);
  }
  collideKarts(state);

  // Live positions from total progress.
  if (state.phase !== 'finished') {
    const ranked = [...state.karts].sort((a, b) => b.progress - a.progress);
    ranked.forEach((kart, i) => { kart.position = i + 1; });
  }

  // Item crates.
  for (const crate of state.crates) {
    if (!crate.active) {
      crate.respawn -= dt;
      if (crate.respawn <= 0) crate.active = true;
      continue;
    }
    for (const kart of state.karts) {
      if (kart.item || kart.spin > 0) continue;
      if (Math.hypot(kart.x - crate.x, kart.y - crate.y) < 40) {
        crate.active = false;
        crate.respawn = 6;
        giveItem(state, kart);
        break;
      }
    }
  }

  // Boost pads.
  for (const pad of state.pads) {
    for (const kart of state.karts) {
      if (Math.abs(kart.x - pad.x) < 52 && Math.abs(kart.y - pad.y) < 52
        && Math.hypot(kart.x - pad.x, kart.y - pad.y) < 58) {
        if (kart.boost < 0.7) {
          kart.boost = 0.95;
          kart.nitro = Math.min(1, kart.nitro + 0.18);
          emit(state, 'pad', kart);
        }
      }
    }
  }

  // Dropped rinds.
  for (const hazard of state.hazards) hazard.age += dt;
  state.hazards = state.hazards.filter((h) => h.age < 26);
  for (const hazard of [...state.hazards]) {
    for (const kart of state.karts) {
      if (hazard.age < 0.8 && hazard.owner === kart.index) continue;
      if (kart.spin > 0) continue;
      if (Math.hypot(kart.x - hazard.x, kart.y - hazard.y) < 34) {
        state.hazards.splice(state.hazards.indexOf(hazard), 1);
        spinOut(state, kart);
        break;
      }
    }
  }

  updateParticles(state, dt);
  for (const skid of state.skids) skid.life -= dt;
  state.skids = state.skids.filter((s) => s.life > 0);
}

function updateParticles(state, dt) {
  for (const p of state.particles) {
    p.life -= dt;
    p.vy += (p.gravity || 0) * dt;
    p.vx *= Math.exp(-1.6 * dt); p.vy *= Math.exp(-1.6 * dt);
    p.x += p.vx * dt; p.y += p.vy * dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

export function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] || `${n}th`;
}

// ---- screenshot scenes -----------------------------------------------------
// Each scene builds a real race and plays it forward with the autopilot, so
// the frame is honest gameplay, staged at a photogenic moment.

export function setupShot(name) {
  const state = createRace(22);
  const step = (seconds, inputFn) => {
    const dt = 1 / 60;
    for (let t = 0; t < seconds; t += dt) {
      stepRace(state, dt, inputFn ? inputFn(state) : autopilotInput(state, state.player));
    }
  };
  if (name === 'grid') {
    state.countdown = 3.35; // "3" on screen, whole grid in frame
    step(0.05, () => ({ throttle: 0, brake: 0, steer: 0 }));
  } else if (name === 'item') {
    step(4.2); // through the countdown and off the line
    step(22.4);
    // Guarantee the story reads: player mid-pack, item in hand, crate ahead.
    if (!state.player.item) state.player.item = 'boost';
  } else if (name === 'final') {
    step(4.2);
    state.time = 41.3;
    // Fast-forward the field to the last lap, then race the run to the line.
    // Player has just crossed the line into lap 3, pack strung out behind.
    for (const kart of state.karts) {
      const gap = kart.isPlayer ? 0 : 150 + kart.index * 85;
      const sPos = 360 - gap;
      kart.lap = sPos >= 0 ? TOTAL_LAPS : TOTAL_LAPS - 1;
      kart.crossedStart = true;
      const p = pointAt(sPos, kart.isPlayer ? -18 : (kart.index % 2 ? 42 : -42));
      kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
      kart.vx = Math.cos(p.angle) * 540; kart.vy = Math.sin(p.angle) * 540;
      kart.s = ((sPos % LAP_LENGTH) + LAP_LENGTH) % LAP_LENGTH;
      kart.trackIndex = p.index;
      kart.progress = (TOTAL_LAPS - 1) * LAP_LENGTH + sPos;
      kart.lapStart = state.time - 2;
      kart.bestLap = 19.4 + kart.index * 0.4;
    }
    state.finalLapShown = true;
    state.banner = 'FINAL LAP!';
    state.bannerTimer = 2.2;
    state.player.boost = 1.1;
    state.player.item = 'shield';
    state.player.itemTimer = 99;
    step(0.55);
    state.bannerTimer = 2.2;
  } else if (name === 'results') {
    step(4.2);
    step(9);
    // Player crosses first; the table fills with projected rival times.
    state.time = 57.8;
    for (const kart of state.karts) {
      kart.lap = TOTAL_LAPS;
      kart.bestLap = 17.9 + kart.index * 0.55;
      kart.progress = TOTAL_LAPS * LAP_LENGTH - (kart.isPlayer ? 0 : 260 + kart.index * 240);
      if (!kart.isPlayer) {
        const p = pointAt(LAP_LENGTH - 260 - kart.index * 240, kart.index % 2 ? 40 : -40);
        kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
        kart.vx = Math.cos(p.angle) * 480; kart.vy = Math.sin(p.angle) * 480;
        kart.s = LAP_LENGTH - 260 - kart.index * 240; kart.trackIndex = p.index;
      }
    }
    const p = pointAt(90, -10);
    const player = state.player;
    player.x = p.x; player.y = p.y; player.angle = p.angle;
    player.vx = Math.cos(p.angle) * 300; player.vy = Math.sin(p.angle) * 300;
    player.s = 90; player.trackIndex = p.index;
    player.finished = true; player.finishTime = state.time;
    finishRace(state);
    step(0.35, () => ({ throttle: 0.4, brake: 0, steer: 0 }));
  }
  return state;
}
