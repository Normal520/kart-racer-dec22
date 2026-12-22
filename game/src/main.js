// Sunpetal Speedway — browser entry point.
// Wires keyboard + mouse into the simulation, runs a fixed-step loop so the
// race feels the same on any refresh rate, and routes sim events to the
// synthesized audio. `?shot=grid|item|final|results` stages a deterministic
// scene from the real rules for screenshots.

import { createRace, stepRace, setupShot } from './sim.js';
import { drawRace, drawTitle } from './render.js';
import { KartAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const audio = new KartAudio();

const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const ui = {
  now: 0,
  mouse: { x: -100, y: -100, down: false },
  buttons: [],
  paused: false,
  muted: false,
  shot,
};

let screen = shot ? 'race' : 'title'; // title | race
let state = shot ? setupShot(shot) : createRace(7);
let raceSeed = 7;

const keys = new Set();
let itemQueued = false;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function startRace() {
  raceSeed = (raceSeed * 31 + 17) % 100000;
  state = createRace(raceSeed);
  screen = 'race';
  ui.paused = false;
  audio.ensure();
  audio.play('click');
  announce('Race started. Three laps, eight karts. Good luck!');
}

function announce(msg) {
  if (statusEl) statusEl.textContent = msg;
}

window.addEventListener('keydown', (e) => {
  const code = e.code;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(code);
  audio.ensure();
  if (code === 'KeyM') {
    ui.muted = !ui.muted;
    audio.setMuted(ui.muted);
  }
  if (screen === 'title' && (code === 'Enter' || code === 'Space')) {
    startRace();
    return;
  }
  if (screen === 'race') {
    if (code === 'Space' || code === 'KeyE') itemQueued = true;
    if (code === 'KeyP' || code === 'Escape') ui.paused = !ui.paused;
    if (code === 'KeyR') startRace();
    if (state.phase === 'finished' && code === 'Enter') startRace();
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => {
  keys.clear();
  // Losing focus mid-corner should not end the race: pause instead.
  if (screen === 'race' && state.phase === 'racing') ui.paused = true;
});

canvas.addEventListener('mousemove', (e) => {
  ui.mouse.x = e.clientX;
  ui.mouse.y = e.clientY;
});
canvas.addEventListener('mousedown', (e) => {
  audio.ensure();
  ui.mouse.x = e.clientX;
  ui.mouse.y = e.clientY;
  ui.mouse.down = true;
  for (const btn of ui.buttons) {
    if (e.clientX >= btn.x && e.clientX <= btn.x + btn.w
      && e.clientY >= btn.y && e.clientY <= btn.y + btn.h) {
      if (btn.id === 'start' || btn.id === 'again') startRace();
      else if (btn.id === 'title') {
        screen = 'title';
        state = createRace(7);
        audio.play('click');
        audio.engineOff();
      }
      ui.mouse.down = false;
      return;
    }
  }
});
window.addEventListener('mouseup', () => { ui.mouse.down = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

function playerInput() {
  const up = keys.has('KeyW') || keys.has('ArrowUp');
  const down = keys.has('KeyS') || keys.has('ArrowDown');
  let steer = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) steer -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) steer += 1;

  // Mouse steering: hold the button and the kart turns toward the cursor,
  // and rolls on the throttle while you hold it.
  let throttle = up ? 1 : 0;
  if (ui.mouse.down && screen === 'race' && state.phase === 'racing') {
    const dx = ui.mouse.x - window.innerWidth / 2;
    const dy = ui.mouse.y - window.innerHeight / 2;
    if (Math.hypot(dx, dy) > 36) {
      const desired = Math.atan2(dy, dx);
      let diff = desired - state.player.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      steer = Math.max(-1, Math.min(1, diff * 2.2));
      throttle = Math.max(throttle, Math.cos(diff) > -0.25 ? 1 : 0);
    }
  }

  const input = {
    throttle,
    brake: down ? 1 : 0,
    steer,
    drift: keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyC'),
    nitro: keys.has('ShiftLeft') || keys.has('ShiftRight'),
    useItem: itemQueued,
  };
  itemQueued = false;
  return input;
}

const STEP = 1 / 60;
let lastAnnouncedLap = 1;
let lastAnnouncedPosition = 3;
let last = performance.now();
let accumulator = 0;

function frame(nowMs) {
  requestAnimationFrame(frame);
  const now = nowMs / 1000;
  ui.now = now;
  const W = window.innerWidth, H = window.innerHeight;

  if (screen === 'title') {
    drawTitle(ctx, W, H, state, ui);
    audio.engineOff();
    last = nowMs;
    return;
  }

  if (!ui.paused && !shot) {
    accumulator += Math.min(0.1, (nowMs - last) / 1000);
    const input = playerInput();
    let first = true;
    while (accumulator >= STEP) {
      stepRace(state, STEP, first ? input : { ...input, useItem: false });
      first = false;
      accumulator -= STEP;
      for (const event of state.events) {
        if (event.kart === 0 || event.kart === -1) audio.play(event.type);
        else if (event.type === 'gust' || event.type === 'finish') audio.play(event.type);
      }
      if (state.phase === 'finished' && state.player.position === 1) {
        announce('You won the Sunpetal Cup!');
      }
      // Screen-reader race commentary: lap and position changes only.
      if (state.player.lap !== lastAnnouncedLap && state.phase === 'racing') {
        lastAnnouncedLap = state.player.lap;
        announce(state.player.lap >= 3
          ? `Final lap! You are in position ${state.player.position} of 8.`
          : `Lap ${state.player.lap} of 3. Position ${state.player.position} of 8.`);
      } else if (state.player.position !== lastAnnouncedPosition && state.phase === 'racing') {
        lastAnnouncedPosition = state.player.position;
        announce(`Position ${state.player.position} of 8.`);
      }
    }
    const speed = Math.hypot(state.player.vx, state.player.vy);
    if (state.phase === 'racing' || state.phase === 'countdown') {
      audio.engine(speed / 770, input.throttle > 0, state.player.boost > 0);
    } else {
      audio.engineOff();
    }
  }
  last = nowMs;
  drawRace(ctx, W, H, state, ui);
}
requestAnimationFrame(frame);
