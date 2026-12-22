// Lantern Bay Grand Prix — an original three-lap kart racer.
//
// Eight karts race the festival circuit around Lantern Bay at dusk:
// drift through the hairpin to charge a mini-boost, grab item crates for
// a chilli boost, a bubble shield, an oil slick or a coin magnet, collect
// coins for bonus boosts, and cross the line first after three laps.
//
// The road is the classic segment renderer: the circuit is a loop of
// short segments (track.js), each projected from the camera every frame
// and painted back to front with its scenery, coins, item crates and any
// rival kart standing on it. The player kart is drawn over the road.

import { SEG_LEN, RUMBLE, ROAD_W, DRAW_DIST, TOTAL_LAPS, buildTrack, cornerName, minimapPoints, minimapAt, makeRng } from './track.js';
import { drawKart, drawSprite, drawItemBox, drawCoin, drawOil } from './kart.js';
import { Sound } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const sound = new Sound();

let W = 1280;
let H = 720;
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const overlap = (x1, w1, x2, w2) => Math.abs(x1 - x2) < (w1 + w2) / 2;

const CAMERA_H = 1180;
const CAMERA_DEPTH = 0.84;
const PLAYER_Z = CAMERA_H * CAMERA_DEPTH;
const MAX_SPEED = 10400;
const BOOST_SPEED = 13600;
const OFFROAD_SPEED = 5200;
const CENTRIFUGAL = 0.36;

const track = buildTrack();
const SEGMENTS = track.segments;
const TRACK_LEN = track.length;
const RACE_LEN = TRACK_LEN * TOTAL_LAPS;
const minimap = minimapPoints();
const rng = makeRng(987654321);

const RIVALS = [
  { name: 'Pippa', body: '#ef476f', helmet: '#ffd166', scarf: '#06d6a0', top: 10600, skill: 0.96 },
  { name: 'Marlo', body: '#118ab2', helmet: '#f8f9fa', scarf: '#ffd166', top: 10450, skill: 0.93 },
  { name: 'Suki', body: '#9b5de5', helmet: '#00f5d4', scarf: '#fee440', top: 10350, skill: 0.91 },
  { name: 'Bram', body: '#f15bb5', helmet: '#14213d', scarf: '#90e0ef', top: 10200, skill: 0.88 },
  { name: 'Noor', body: '#06d6a0', helmet: '#ef476f', scarf: '#f8f9fa', top: 10050, skill: 0.86 },
  { name: 'Felix', body: '#ff9f1c', helmet: '#118ab2', scarf: '#ef476f', top: 9900, skill: 0.83 },
  { name: 'Ada', body: '#4cc9f0', helmet: '#7209b7', scarf: '#ffd166', top: 9750, skill: 0.80 },
];

const ITEMS = {
  chilli: { label: 'Chilli Boost', icon: '🌶', blurb: 'a fiery burst of speed' },
  bubble: { label: 'Bubble Shield', icon: '🫧', blurb: 'one spin-out, absorbed' },
  oil: { label: 'Oil Slick', icon: '🛢', blurb: 'dropped behind you' },
  magnet: { label: 'Coin Magnet', icon: '🧲', blurb: 'coins fly to you' },
};
const ITEM_KEYS = Object.keys(ITEMS);

const DIFFICULTIES = [
  { id: 'casual', label: 'Casual', ai: 0.92 },
  { id: 'cup', label: 'Festival Cup', ai: 1.0 },
  { id: 'pro', label: 'Grand Prix', ai: 1.06 },
];

const state = {
  mode: 'title', // title | countdown | race | finished | paused
  pausedFrom: 'race',
  difficulty: 1,
  t: 0,
  raceTime: 0,
  countdown: 0,
  countdownBeep: 4,
  skyOffset: 0,
  hillOffset: 0,
  message: '',
  messageUntil: 0,
  radio: '',
  radioUntil: 0,
  radioTimer: 0,
  buttons: [],
  particles: [],
  oils: [],
  shot: null,
  finishShownAt: 0,
  results: [],
};

const player = {
  name: 'You', body: '#e63946', helmet: '#ffd166', scarf: '#90e0ef', number: 7,
  progress: 0, x: 0.45, speed: 0, steer: 0,
  item: null, rouletteUntil: 0, rouletteItem: null,
  boostUntil: 0, shieldUntil: 0, magnetUntil: 0, spinUntil: 0,
  driftCharge: 0, drifting: false,
  coins: 0, coinBank: 0,
  lapStart: 0, lapTimes: [], bestLap: null,
  finished: false, finishTime: null,
};

let rivals = [];

function gridSlot(i) {
  // Two columns of grid slots ahead of the player, who starts eighth.
  const row = Math.floor(i / 2);
  return { progress: 650 + row * 720, x: i % 2 === 0 ? -0.45 : 0.45 };
}

function resetRace() {
  Object.assign(player, {
    progress: 0, x: 0.45, speed: 0, steer: 0,
    item: null, rouletteUntil: 0, rouletteItem: null,
    boostUntil: 0, shieldUntil: 0, magnetUntil: 0, spinUntil: 0,
    driftCharge: 0, drifting: false, coins: 0, coinBank: 0,
    lapStart: 0, lapTimes: [], bestLap: null,
    finished: false, finishTime: null,
  });
  rivals = RIVALS.map((def, i) => ({
    ...def,
    number: i + 1,
    progress: gridSlot(i).progress,
    x: gridSlot(i).x,
    speed: 0,
    lane: gridSlot(i).x,
    laneTimer: 2 + rng() * 4,
    itemTimer: 7 + rng() * 9,
    boostUntil: 0,
    spinUntil: 0,
    finished: false,
    finishTime: null,
  }));
  state.oils = [];
  state.particles = [];
  state.raceTime = 0;
  state.results = [];
  for (const seg of SEGMENTS) {
    for (const coin of seg.coins) coin.taken = false;
    if (seg.itemBox) for (const box of seg.itemBox) box.takenUntil = 0;
  }
}
resetRace();

function segmentAt(progress) {
  const p = ((progress % TRACK_LEN) + TRACK_LEN) % TRACK_LEN;
  return SEGMENTS[Math.floor(p / SEG_LEN) % SEGMENTS.length];
}

function lapOf(progress) {
  return clamp(Math.floor(progress / TRACK_LEN) + 1, 1, TOTAL_LAPS);
}

function standings() {
  const all = [player, ...rivals];
  return [...all].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}

function playerPosition() {
  return standings().indexOf(player) + 1;
}

function say(message, seconds = 2.6) {
  state.message = message;
  state.messageUntil = state.t + seconds;
}

function radio(message, seconds = 4) {
  state.radio = message;
  state.radioUntil = state.t + seconds;
}

function announce(text) {
  statusEl.textContent = text;
}

function fmtTime(sec) {
  if (sec == null || !isFinite(sec)) return '--:--.-';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] || `${n}th`;
}

// ---------------------------------------------------------------- input
const keys = new Set();
let mouseSteer = null;
let touchSteer = 0;
let touchGas = false;

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (e.repeat) return;
  keys.add(k);
  sound.ensure();
  if (k === 'm') say(sound.toggleMute() ? 'Sound off' : 'Sound on', 1.4);
  if (k === 'p' || k === 'escape') togglePause();
  if (state.mode === 'title') {
    if (k === '1') state.difficulty = 0;
    if (k === '2') state.difficulty = 1;
    if (k === '3') state.difficulty = 2;
    if (k === 'enter' || k === ' ') startCountdown();
  } else if (state.mode === 'finished') {
    if (k === 'r' || k === 'enter') { resetRace(); state.mode = 'title'; }
  } else if (state.mode === 'race') {
    if (k === ' ' || k === 'e') useItem();
    if (k === 'r' && player.finished) { resetRace(); state.mode = 'title'; }
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

function pointerPos(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.clientY };
}

canvas.addEventListener('pointerdown', (e) => {
  sound.ensure();
  const { x, y } = pointerPos(e);
  for (const b of state.buttons) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      b.action();
      return;
    }
  }
  if (state.mode === 'race') mouseSteer = clamp((x / W - 0.5) * 2.4, -1, 1);
});
canvas.addEventListener('pointermove', (e) => {
  if (mouseSteer !== null && state.mode === 'race') {
    const { x } = pointerPos(e);
    mouseSteer = clamp((x / W - 0.5) * 2.4, -1, 1);
  }
});
window.addEventListener('pointerup', () => { mouseSteer = null; });

function bindTouch(id, down, up) {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); sound.ensure(); down(); });
  el.addEventListener('pointerup', () => up && up());
  el.addEventListener('pointerleave', () => up && up());
}
bindTouch('btn-left', () => { touchSteer = -1; }, () => { if (touchSteer < 0) touchSteer = 0; });
bindTouch('btn-right', () => { touchSteer = 1; }, () => { if (touchSteer > 0) touchSteer = 0; });
bindTouch('btn-gas', () => { touchGas = true; }, () => { touchGas = false; });
bindTouch('btn-item', () => { if (state.mode === 'race') useItem(); });

function togglePause() {
  if (state.mode === 'race' || state.mode === 'countdown') {
    state.pausedFrom = state.mode;
    state.mode = 'paused';
    sound.stopEngine();
  } else if (state.mode === 'paused') {
    state.mode = state.pausedFrom;
  }
}

function startCountdown() {
  resetRace();
  state.mode = 'countdown';
  state.countdown = 3.6;
  state.countdownBeep = 4;
  sound.startEngine();
  radio('Eight karts on the grid at Lantern Bay. Three laps, one trophy.');
  announce('Race starting. Three laps against seven rivals.');
}

// ---------------------------------------------------------------- items
function grantItem() {
  // Trailing karts draw stronger items: the further back, the likelier a
  // chilli boost turns up in the crate.
  const pos = playerPosition();
  const roll = rng();
  let key;
  if (pos >= 6 && roll < 0.55) key = 'chilli';
  else if (pos <= 2 && roll < 0.4) key = 'oil';
  else key = ITEM_KEYS[Math.floor(rng() * ITEM_KEYS.length)];
  player.item = key;
  say(`${ITEMS[key].label} — ${ITEMS[key].blurb}. Space to use.`, 2.8);
}

function useItem() {
  if (!player.item || player.spinUntil > state.raceTime) return;
  const key = player.item;
  player.item = null;
  if (key === 'chilli') {
    player.boostUntil = state.raceTime + 2.6;
    sound.boost();
    say('Chilli boost!', 1.4);
    burst(W / 2, H * 0.86, 26, ['#ffb703', '#fb8500', '#fff3b0'], 260);
  } else if (key === 'bubble') {
    player.shieldUntil = state.raceTime + 9;
    sound.shield();
    say('Bubble shield up', 1.6);
  } else if (key === 'oil') {
    state.oils.push({ progress: player.progress - 420, x: player.x, owner: 'You', born: state.raceTime });
    sound.oil();
    say('Oil slick dropped', 1.6);
  } else if (key === 'magnet') {
    player.magnetUntil = state.raceTime + 6;
    sound.itemBox();
    say('Coin magnet on', 1.6);
  }
}

function burst(x, y, n, colors, power = 200) {
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2;
    const v = (0.3 + rng() * 0.7) * power;
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.35,
      life: 0, ttl: 0.5 + rng() * 0.8, size: 2 + rng() * 4,
      color: colors[Math.floor(rng() * colors.length)], gravity: 520,
    });
  }
}

function confetti() {
  const colors = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#f8f9fa'];
  for (let i = 0; i < 160; i++) {
    state.particles.push({
      x: rng() * W, y: -20 - rng() * H * 0.4,
      vx: (rng() - 0.5) * 90, vy: 90 + rng() * 160,
      life: 0, ttl: 2.6 + rng() * 1.6, size: 4 + rng() * 6,
      color: colors[i % colors.length], gravity: 60, flutter: rng() * 9,
    });
  }
}

// ---------------------------------------------------------------- update
function updatePlayer(dt) {
  const prevProgress = player.progress;
  const prevLap = Math.floor(prevProgress / TRACK_LEN);
  const spinning = player.spinUntil > state.raceTime;
  const boosting = player.boostUntil > state.raceTime;

  let steer = 0;
  if (!spinning) {
    if (keys.has('arrowleft') || keys.has('a')) steer -= 1;
    if (keys.has('arrowright') || keys.has('d')) steer += 1;
    if (mouseSteer !== null) steer = mouseSteer;
    if (touchSteer) steer = touchSteer;
  }
  player.steer = lerp(player.steer, steer, Math.min(1, dt * 10));

  const speedPct = player.speed / MAX_SPEED;
  const seg = segmentAt(player.progress);
  const wantDrift = (keys.has('shift')) && steer !== 0 && speedPct > 0.52 && !spinning;
  if (wantDrift) {
    if (!player.drifting) player.driftCharge = 0;
    player.drifting = true;
    player.driftCharge = Math.min(1.6, player.driftCharge + dt);
    if (rng() < 0.75) {
      state.particles.push({
        x: W / 2 + (rng() < 0.5 ? -1 : 1) * W * 0.075, y: H * 0.90,
        vx: -steer * (120 + rng() * 160), vy: -(40 + rng() * 120),
        life: 0, ttl: 0.35 + rng() * 0.3, size: 2 + rng() * 3,
        color: player.driftCharge > 0.9 ? '#4cc9f0' : '#ffd166', gravity: 300,
      });
    }
  } else if (player.drifting) {
    player.drifting = false;
    if (player.driftCharge > 0.45 && !spinning) {
      player.boostUntil = Math.max(player.boostUntil, state.raceTime + 0.55 + player.driftCharge * 0.55);
      sound.boost();
      say('Drift boost!', 1.2);
    }
    player.driftCharge = 0;
  }

  const dx = dt * 2.15 * clamp(speedPct, 0, 1.15) * (player.drifting ? 1.38 : 1);
  player.x += steer * dx;
  player.x -= dx * speedPct * seg.curve * CENTRIFUGAL * (player.drifting ? 0.55 : 1);
  player.x = clamp(player.x, -2.4, 2.4);

  const gas = keys.has('arrowup') || keys.has('w') || touchGas || mouseSteer !== null;
  const brake = keys.has('arrowdown') || keys.has('s');
  const offroad = Math.abs(player.x) > 1;
  let top = boosting ? BOOST_SPEED : MAX_SPEED;
  if (offroad && !boosting) top = OFFROAD_SPEED;
  if (spinning) top = 1400;

  if (gas && !spinning && player.speed < top) {
    player.speed = Math.min(top, player.speed + (boosting ? 7800 : 5400) * dt);
  } else if (!gas) {
    player.speed -= 1700 * dt;
  }
  if (brake) player.speed -= 9200 * dt;
  if (player.speed > top) player.speed = Math.max(top, player.speed - (offroad ? 5200 : 2600) * dt);
  player.speed = clamp(player.speed, 0, BOOST_SPEED);

  if (offroad && player.speed > 2600 && rng() < 0.8) {
    state.particles.push({
      x: W / 2 + (rng() - 0.5) * W * 0.16, y: H * 0.91,
      vx: (rng() - 0.5) * 160, vy: -(60 + rng() * 160),
      life: 0, ttl: 0.4 + rng() * 0.4, size: 3 + rng() * 5,
      color: 'rgba(222,184,135,0.8)', gravity: 240,
    });
  }
  if (boosting && rng() < 0.9) {
    state.particles.push({
      x: W / 2 + (rng() < 0.5 ? -1 : 1) * W * 0.045, y: H * 0.90,
      vx: (rng() - 0.5) * 60, vy: 190 + rng() * 160,
      life: 0, ttl: 0.3, size: 3 + rng() * 4,
      color: rng() < 0.5 ? '#ffb703' : '#fb8500', gravity: -60,
    });
  }

  player.progress += player.speed * dt;
  checkOil(player, prevProgress, 'You');
  checkPickups();
  bumpRivals();

  const newLap = Math.floor(player.progress / TRACK_LEN);
  if (newLap > prevLap && !player.finished) {
    const lapTime = state.raceTime - player.lapStart;
    player.lapTimes.push(lapTime);
    if (!player.bestLap || lapTime < player.bestLap) player.bestLap = lapTime;
    player.lapStart = state.raceTime;
    for (const s of SEGMENTS) for (const coin of s.coins) coin.taken = false;
    if (player.progress >= RACE_LEN) {
      finishPlayer();
    } else {
      sound.lap();
      const lap = lapOf(player.progress);
      say(lap === TOTAL_LAPS ? 'Final lap!' : `Lap ${lap} of ${TOTAL_LAPS}`, 2.6);
      radio(lap === TOTAL_LAPS
        ? `Final lap — you are ${ordinal(playerPosition())} of 8. Bring it home!`
        : `Lap ${lap}: ${ordinal(playerPosition())} of 8, last lap ${fmtTime(lapTime)}.`);
      announce(`Lap ${lap} of ${TOTAL_LAPS}, position ${playerPosition()} of 8.`);
    }
  }
  sound.setEngine(clamp(player.speed / MAX_SPEED, 0, 1.3), state.mode === 'race');
}

function finishPlayer() {
  player.finished = true;
  player.finishTime = state.raceTime;
  state.mode = 'finished';
  state.finishShownAt = state.t + 1.1;
  state.results = standings();
  const pos = playerPosition();
  sound.fanfare(pos === 1);
  sound.stopEngine();
  if (pos <= 3) confetti();
  say(pos === 1 ? 'You win the Lantern Bay Grand Prix!' : `Finished ${ordinal(pos)} of 8`, 5);
  announce(`Finished ${ordinal(pos)} of 8 in ${fmtTime(player.finishTime)}.`);
}

function checkOil(entity, prevProgress, who) {
  for (const oil of state.oils) {
    if (oil.owner === who) continue;
    if (state.raceTime - oil.born < 0.6) continue;
    if (prevProgress < oil.progress && entity.progress >= oil.progress && Math.abs(entity.x - oil.x) < 0.30) {
      oil.progress = -Infinity; // spent
      if (who === 'You' && player.shieldUntil > state.raceTime) {
        player.shieldUntil = 0;
        say('Bubble shield saved you!', 2);
        sound.shield();
        burst(W / 2, H * 0.82, 22, ['#90e0ef', '#caf0f8', '#ffffff'], 220);
      } else {
        entity.spinUntil = state.raceTime + 1.25;
        entity.speed *= 0.32;
        if (who === 'You') {
          sound.spin();
          say('Oil! You spin out!', 2);
        } else {
          radio(`${who} spins on an oil slick at ${cornerName((entity.progress % TRACK_LEN) / TRACK_LEN)}!`);
        }
      }
    }
  }
  state.oils = state.oils.filter((o) => o.progress > -Infinity && state.raceTime - o.born < 30);
}

function checkPickups() {
  const seg = segmentAt(player.progress);
  const next = SEGMENTS[(seg.index + 1) % SEGMENTS.length];
  for (const s of [seg, next]) {
    if (s.itemBox && !player.item && player.rouletteUntil <= state.raceTime) {
      for (const box of s.itemBox) {
        if (box.takenUntil <= state.raceTime && Math.abs(player.x - box.x) < 0.36) {
          box.takenUntil = state.raceTime + 9;
          player.rouletteUntil = state.raceTime + 0.75;
          player.rouletteItem = ITEM_KEYS[Math.floor(rng() * ITEM_KEYS.length)];
          sound.itemBox();
          burst(W / 2, H * 0.78, 18, ['#ffd166', '#ffb703', '#fff3b0'], 200);
        }
      }
    }
    for (const coin of s.coins) {
      if (!coin.taken && Math.abs(player.x - coin.x) < 0.34) collectCoin(coin);
    }
  }
  if (player.rouletteUntil > 0 && player.rouletteUntil <= state.raceTime && !player.item) {
    player.rouletteUntil = 0;
    grantItem();
  }
  // The magnet vacuums coins from the road just ahead.
  if (player.magnetUntil > state.raceTime) {
    for (let i = 0; i < 6; i++) {
      const s = SEGMENTS[(seg.index + i) % SEGMENTS.length];
      for (const coin of s.coins) {
        if (!coin.taken && Math.abs(player.x - coin.x) < 0.8) collectCoin(coin);
      }
    }
  }
}

function collectCoin(coin) {
  coin.taken = true;
  player.coins += 1;
  player.coinBank += 1;
  sound.coin();
  burst(W / 2 + (rng() - 0.5) * 90, H * 0.84, 7, ['#ffd60a', '#fff3b0'], 130);
  if (player.coinBank >= 20) {
    player.coinBank = 0;
    player.boostUntil = Math.max(player.boostUntil, state.raceTime + 0.8);
    say('20 coins — bonus boost!', 1.8);
    sound.boost();
  }
}

function bumpRivals() {
  for (const r of rivals) {
    const gap = r.progress - player.progress;
    if (Math.abs(gap) < 380 && overlap(player.x, 0.42, r.x, 0.42)) {
      const push = player.x < r.x ? -1 : 1;
      player.x += push * 0.012;
      r.x -= push * 0.012;
      if (gap > 0 && player.speed > r.speed) {
        player.speed = r.speed + (player.speed - r.speed) * 0.35;
        sound.bump();
        say(`Bumped ${r.name}!`, 1.1);
      } else if (gap < 0 && r.speed > player.speed) {
        r.speed = player.speed + (r.speed - player.speed) * 0.4;
      }
    }
  }
}

function updateRival(r, dt) {
  const prevProgress = r.progress;
  const spinning = r.spinUntil > state.raceTime;
  const boosting = r.boostUntil > state.raceTime;
  const seg = segmentAt(r.progress + SEG_LEN * 6);
  const diff = DIFFICULTIES[state.difficulty].ai;

  // Rubber-banding keeps the pack honest but beatable: leaders ease off
  // a touch, stragglers find a little extra.
  const gapToPlayer = r.progress - player.progress;
  let rubber = 1;
  if (gapToPlayer > 9000) rubber = 0.965;
  else if (gapToPlayer < -9000) rubber = 1.035;

  const curveFactor = 1 - Math.min(0.24, Math.abs(seg.curve) * 0.034) * (1.15 - r.skill * 0.3);
  let top = r.top * diff * curveFactor * rubber;
  if (boosting) top *= 1.32;
  if (spinning) top = 1300;
  if (r.finished) top = Math.min(top, 6200);

  if (r.speed < top) r.speed = Math.min(top, r.speed + 4600 * dt);
  else r.speed = Math.max(top, r.speed - 6800 * dt);

  // Wander between lanes, take the inside of bends, dodge oil.
  r.laneTimer -= dt;
  if (r.laneTimer <= 0) {
    r.laneTimer = 2.5 + rng() * 4;
    r.lane = clamp(-seg.curve * 0.12 + (rng() - 0.5) * 0.9, -0.72, 0.72);
  }
  for (const oil of state.oils) {
    const ahead = oil.progress - r.progress;
    if (ahead > 0 && ahead < 1500 && Math.abs(r.x - oil.x) < 0.45 && rng() < r.skill) {
      r.lane = clamp(oil.x + (r.x < oil.x ? -0.62 : 0.62), -0.8, 0.8);
    }
  }
  const steerRate = 0.85 * dt * clamp(r.speed / MAX_SPEED, 0, 1);
  r.x += clamp(r.lane - r.x, -steerRate, steerRate);
  r.x = clamp(r.x, -0.92, 0.92);

  // Rivals use items too: a boost when chasing you, oil when you chase them.
  r.itemTimer -= dt;
  if (r.itemTimer <= 0 && !r.finished && !spinning) {
    r.itemTimer = 8 + rng() * 10;
    if (gapToPlayer < -1200 && gapToPlayer > -11000 && rng() < 0.75) {
      r.boostUntil = state.raceTime + 2.2;
      radio(`${r.name} lights a chilli boost!`);
    } else if (gapToPlayer > 900 && gapToPlayer < 5200 && rng() < 0.6) {
      state.oils.push({ progress: r.progress - 420, x: r.x, owner: r.name, born: state.raceTime });
      radio(`${r.name} drops an oil slick ahead of you!`);
    }
  }

  r.progress += r.speed * dt;
  checkOil(r, prevProgress, r.name);
  if (!r.finished && r.progress >= RACE_LEN) {
    r.finished = true;
    r.finishTime = state.raceTime;
    radio(`${r.name} crosses the line!`);
  }
}

function updateRadio(dt) {
  state.radioTimer -= dt;
  if (state.radioTimer > 0 || state.mode !== 'race') return;
  state.radioTimer = 9 + rng() * 7;
  const pos = playerPosition();
  const corner = cornerName((player.progress % TRACK_LEN) / TRACK_LEN);
  const order = standings();
  const ahead = order[pos - 2];
  const behind = order[pos];
  const lines = [
    `${corner}: you run ${ordinal(pos)} of 8.`,
    ahead ? `${ahead.name} is just ahead at ${corner}.` : `Clear road ahead at ${corner} — you lead!`,
    behind ? `${behind.name} is filling your mirrors.` : 'Nobody behind you now.',
    `Lap ${lapOf(player.progress)} of ${TOTAL_LAPS}, ${player.coins} coins in the purse.`,
  ];
  radio(lines[Math.floor(rng() * lines.length)]);
}

function update(dt) {
  state.t += dt;
  // Particles always drift, even on the title screen.
  for (const p of state.particles) {
    p.life += dt;
    p.x += p.vx * dt + (p.flutter ? Math.sin(state.t * 7 + p.flutter) * 46 * dt : 0);
    p.y += p.vy * dt;
    p.vy += p.gravity * dt;
  }
  state.particles = state.particles.filter((p) => p.life < p.ttl);

  if (state.mode === 'countdown') {
    state.countdown -= dt;
    const whole = Math.ceil(state.countdown - 0.6);
    if (whole !== state.countdownBeep && whole >= 0 && whole <= 3) {
      state.countdownBeep = whole;
      sound.beep(whole === 0);
    }
    if (state.countdown <= 0.6) {
      state.mode = 'race';
      player.lapStart = 0;
      say('GO!', 1.4);
      radio('Lights out at Lantern Bay!');
      announce('Go! Race started.');
    }
    sound.setEngine(keys.has('arrowup') || keys.has('w') ? 0.55 : 0.12, true);
    return;
  }
  if (state.mode !== 'race' && state.mode !== 'finished') return;

  if (state.mode === 'race') state.raceTime += dt;
  else {
    // After the flag, cruise to a stop while the results settle.
    player.speed = Math.max(0, player.speed - 2400 * dt);
    player.progress += player.speed * dt;
    for (const r of rivals) updateRival(r, dt);
    if (!state.results.length) state.results = standings();
    else state.results = standings();
    return;
  }

  updatePlayer(dt);
  for (const r of rivals) updateRival(r, dt);
  updateRadio(dt);

  const seg = segmentAt(player.progress);
  state.skyOffset += seg.curve * (player.speed / MAX_SPEED) * dt * 0.012;
  state.hillOffset += seg.curve * (player.speed / MAX_SPEED) * dt * 0.03;
}

// ---------------------------------------------------------------- render
function project(p, cameraX, cameraY, cameraZ) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = p.world.y - cameraY;
  p.camera.z = p.world.z - cameraZ;
  p.screen.scale = CAMERA_DEPTH / Math.max(1, p.camera.z);
  p.screen.x = Math.round(W / 2 + p.screen.scale * p.camera.x * W / 2);
  p.screen.y = Math.round(H / 2 - p.screen.scale * p.camera.y * H / 2);
  p.screen.w = Math.round(p.screen.scale * ROAD_W * W / 2);
}

function polygon(x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

function drawBackground() {
  const horizon = H * 0.52;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#1d3557');
  sky.addColorStop(0.45, '#457b9d');
  sky.addColorStop(0.78, '#f4a261');
  sky.addColorStop(1, '#ffd6a5');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, horizon + 2);

  // Low sun over the bay.
  const sunX = W * (0.72 - (state.skyOffset % 1) * 0.12);
  const sunY = horizon - H * 0.13;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, H * 0.30);
  glow.addColorStop(0, 'rgba(255,236,190,0.95)');
  glow.addColorStop(0.25, 'rgba(255,190,120,0.55)');
  glow.addColorStop(1, 'rgba(255,160,90,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - H * 0.3, sunY - H * 0.3, H * 0.6, H * 0.6);
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath();
  ctx.arc(sunX, sunY, H * 0.045, 0, Math.PI * 2);
  ctx.fill();

  // Clouds drifting with parallax.
  ctx.fillStyle = 'rgba(255,240,225,0.75)';
  for (let i = 0; i < 7; i++) {
    const cx = ((i * 0.23 - state.skyOffset * 0.25) % 1.3 + 1.3) % 1.3 * W - W * 0.15;
    const cy = H * (0.07 + (i % 3) * 0.055);
    const cw = W * (0.07 + (i % 4) * 0.018);
    for (const [ox, oy, r] of [[0, 0, 0.5], [0.4, 0.08, 0.38], [-0.4, 0.1, 0.34]]) {
      ctx.beginPath();
      ctx.ellipse(cx + ox * cw, cy + oy * cw * 0.4, cw * r, cw * r * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Far headland, then the nearer pine hill, both sliding with curves.
  for (const layer of [
    { off: state.skyOffset * 0.6, base: horizon, amp: H * 0.13, color: '#33526e', seed: 1.7 },
    { off: state.hillOffset, base: horizon + 4, amp: H * 0.085, color: '#1f4d3a', seed: 4.2 },
  ]) {
    ctx.fillStyle = layer.color;
    ctx.beginPath();
    ctx.moveTo(0, layer.base);
    for (let x = 0; x <= W; x += 16) {
      const t = x / W * 5.2 + layer.off * 4 + layer.seed;
      const y = layer.base - layer.amp * (0.45 + 0.35 * Math.sin(t) + 0.2 * Math.sin(t * 2.7 + 1.3));
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, layer.base);
    ctx.closePath();
    ctx.fill();
  }

  // The ferris wheel on the pier, turning slowly.
  const fwX = W * (0.16 - (state.hillOffset % 1) * 0.05);
  const fwY = horizon - H * 0.115;
  const fwR = H * 0.105;
  ctx.strokeStyle = 'rgba(20,33,61,0.8)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(fwX, fwY, fwR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(fwX, fwY);
  ctx.lineTo(fwX - fwR * 0.55, horizon + 4);
  ctx.moveTo(fwX, fwY);
  ctx.lineTo(fwX + fwR * 0.55, horizon + 4);
  ctx.stroke();
  const cabinColors = ['#ef476f', '#ffd166', '#06d6a0', '#90e0ef'];
  for (let i = 0; i < 10; i++) {
    const a = state.t * 0.12 + (i / 10) * Math.PI * 2;
    const cx = fwX + Math.cos(a) * fwR;
    const cy = fwY + Math.sin(a) * fwR;
    ctx.strokeStyle = 'rgba(20,33,61,0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(fwX, fwY);
    ctx.lineTo(cx, cy);
    ctx.stroke();
    ctx.fillStyle = cabinColors[i % cabinColors.length];
    ctx.beginPath();
    ctx.arc(cx, cy + 6, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sea glitter on the right of the horizon.
  ctx.fillStyle = '#2a7f9e';
  ctx.fillRect(W * 0.58, horizon - 3, W * 0.42, 5);
  ctx.fillStyle = 'rgba(255,220,160,0.8)';
  for (let i = 0; i < 26; i++) {
    const gx = W * 0.60 + ((i * 137.5) % (W * 0.38));
    const gy = horizon - 2 + (i % 3);
    ctx.fillRect(gx, gy, 10 + (i % 4) * 7, 1.6);
  }

  // Ground base under the road polygons.
  ctx.fillStyle = '#3d8b5f';
  ctx.fillRect(0, horizon, W, H - horizon);
}

function renderSegment(seg) {
  const p1 = seg.p1.screen;
  const p2 = seg.p2.screen;
  const band = Math.floor(seg.index / RUMBLE) % 2 === 0;
  const grass = band ? '#43a066' : '#3d945e';
  const rumble = band ? '#e63946' : '#f8f9fa';
  const road = band ? '#4a4e69' : '#454a63';
  const lane = band ? 'rgba(248,249,250,0.85)' : 'rgba(248,249,250,0)';

  ctx.fillStyle = grass;
  ctx.fillRect(0, p2.y, W, p1.y - p2.y);

  const r1 = p1.w / 7;
  const r2 = p2.w / 7;
  polygon(p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y, rumble);
  polygon(p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y, rumble);
  polygon(p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, road);

  if (seg.index < 3) {
    // Chequered start line.
    const squares = 8;
    for (let i = 0; i < squares; i++) {
      const fx1 = -1 + (i / squares) * 2;
      const fx2 = -1 + ((i + 1) / squares) * 2;
      polygon(
        p1.x + p1.w * fx1, p1.y, p1.x + p1.w * fx2, p1.y,
        p2.x + p2.w * fx2, p2.y, p2.x + p2.w * fx1, p2.y,
        i % 2 === 0 ? '#f8f9fa' : '#171a24',
      );
    }
  } else if (lane !== 'rgba(248,249,250,0)') {
    const lw1 = p1.w * 0.018;
    const lw2 = p2.w * 0.018;
    for (const laneX of [-1 / 3, 1 / 3]) {
      polygon(
        p1.x + p1.w * laneX - lw1, p1.y, p1.x + p1.w * laneX + lw1, p1.y,
        p2.x + p2.w * laneX + lw2, p2.y, p2.x + p2.w * laneX - lw2, p2.y, lane,
      );
    }
  }

  // Dusk haze swallows the far end of the road.
  if (seg.fog > 0.02) {
    ctx.fillStyle = `rgba(244,162,97,${(seg.fog * 0.55).toFixed(3)})`;
    ctx.fillRect(0, p2.y, W, p1.y - p2.y);
  }
}

function renderRoad() {
  const camProgress = player.progress - PLAYER_Z;
  const camZ = ((camProgress % TRACK_LEN) + TRACK_LEN) % TRACK_LEN;
  const base = segmentAt(camZ);
  const basePct = (camZ % SEG_LEN) / SEG_LEN;
  const playerSeg = segmentAt(player.progress);
  const playerPct = (player.progress % SEG_LEN) / SEG_LEN;
  const camY = CAMERA_H + lerp(playerSeg.y1, playerSeg.y2, playerPct);

  let x = 0;
  let dx = -(base.curve * basePct);
  let maxY = H;

  const drawn = [];
  for (let n = 0; n < DRAW_DIST; n++) {
    const seg = SEGMENTS[(base.index + n) % SEGMENTS.length];
    seg.looped = seg.index < base.index;
    seg.fog = Math.pow(n / DRAW_DIST, 2.1);
    seg.clip = maxY;
    const loopZ = seg.looped ? TRACK_LEN : 0;
    project(seg.p1, player.x * ROAD_W - x, camY, camZ - loopZ);
    project(seg.p2, player.x * ROAD_W - x - dx, camY, camZ - loopZ);
    x += dx;
    dx += seg.curve;
    if (seg.p1.camera.z <= CAMERA_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) {
      continue;
    }
    renderSegment(seg);
    drawn.push(seg);
    maxY = seg.p1.screen.y;
  }

  // Objects, far to near, clipped by the crest that hides them.
  const rivalsBySeg = new Map();
  for (const r of rivals) {
    const rel = r.progress - player.progress;
    if (rel < -600 || rel > DRAW_DIST * SEG_LEN) continue;
    const idx = segmentAt(r.progress).index;
    if (!rivalsBySeg.has(idx)) rivalsBySeg.set(idx, []);
    rivalsBySeg.get(idx).push(r);
  }
  const oilsBySeg = new Map();
  for (const oil of state.oils) {
    const rel = oil.progress - player.progress;
    if (rel < -400 || rel > DRAW_DIST * SEG_LEN) continue;
    const idx = segmentAt(oil.progress).index;
    if (!oilsBySeg.has(idx)) oilsBySeg.set(idx, []);
    oilsBySeg.get(idx).push(oil);
  }

  for (let i = drawn.length - 1; i >= 0; i--) {
    const seg = drawn[i];
    const p1 = seg.p1.screen;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, seg.clip);
    ctx.clip();

    for (const oil of oilsBySeg.get(seg.index) || []) {
      drawOil(ctx, p1.x + p1.scale * oil.x * ROAD_W * W / 2, p1.y, p1.w * 0.42);
    }
    for (const coin of seg.coins) {
      if (coin.taken) continue;
      drawCoin(ctx, p1.x + p1.scale * coin.x * ROAD_W * W / 2, p1.y, clamp(p1.w * 0.085, 3, 52), state.t + coin.spin);
    }
    if (seg.itemBox) {
      for (const box of seg.itemBox) {
        if (box.takenUntil > state.raceTime && state.mode === 'race') continue;
        drawItemBox(ctx, p1.x + p1.scale * box.x * ROAD_W * W / 2, p1.y - p1.w * 0.16, clamp(p1.w * 0.17, 4, 84), state.t + box.bob);
      }
    }
    for (const sprite of seg.sprites) {
      const sx = p1.x + p1.scale * sprite.offset * ROAD_W * W / 2;
      const size = Math.min(p1.w * 0.62 * sprite.scale, H * 0.66);
      if (sx > -size * 2 && sx < W + size * 2) {
        drawSprite(ctx, sprite.kind, sx, p1.y, size, sprite.hue || 0, state.t);
      }
    }
    const here = (rivalsBySeg.get(seg.index) || []).sort((a, b) => b.progress - a.progress);
    for (const r of here) {
      const pct = (r.progress % SEG_LEN) / SEG_LEN;
      const roadHalf = lerp(seg.p1.screen.w, seg.p2.screen.w, pct);
      const sx = lerp(seg.p1.screen.x, seg.p2.screen.x, pct) + lerp(seg.p1.screen.scale, seg.p2.screen.scale, pct) * r.x * ROAD_W * W / 2;
      const sy = lerp(seg.p1.screen.y, seg.p2.screen.y, pct);
      const kartW = roadHalf * 0.175;
      drawKart(ctx, sx, sy, kartW, r.body, r.helmet, {
        number: r.number,
        name: kartW > 52 ? r.name : null,
        scarf: r.scarf,
        scarfPhase: state.t + r.number,
        boost: r.boostUntil > state.raceTime,
        spin: r.spinUntil > state.raceTime ? (r.spinUntil - state.raceTime) * 9 : 0,
        steer: clamp((r.lane - r.x) * 2, -1, 1),
      });
    }
    ctx.restore();
  }
}

function renderPlayerKart() {
  const speedPct = player.speed / MAX_SPEED;
  const bounce = Math.abs(player.x) > 1 && player.speed > 2000
    ? Math.sin(state.t * 42) * 3.2
    : Math.sin(state.t * 17) * 1.1 * speedPct;
  const kartW = clamp(W * 0.155, 128, 215);
  const kx = W / 2 + player.steer * W * 0.012;
  const ky = H * 0.965 + bounce;
  drawKart(ctx, kx, ky, kartW, player.body, player.helmet, {
    number: player.number,
    scarf: player.scarf,
    scarfPhase: state.t * (0.6 + speedPct),
    steer: player.steer,
    boost: player.boostUntil > state.raceTime,
    shield: player.shieldUntil > state.raceTime,
    spin: player.spinUntil > state.raceTime ? (player.spinUntil - state.raceTime) * 9 : 0,
  });
  // Speed lines while boosting.
  if (player.boostUntil > state.raceTime) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + state.t * 2;
      const r0 = Math.min(W, H) * 0.36;
      const r1 = r0 + 40 + (i % 4) * 22;
      ctx.beginPath();
      ctx.moveTo(W / 2 + Math.cos(a) * r0, H / 2 + Math.sin(a) * r0 * 0.72);
      ctx.lineTo(W / 2 + Math.cos(a) * r1, H / 2 + Math.sin(a) * r1 * 0.72);
      ctx.stroke();
    }
  }
}

function panel(x, y, w, h, alpha = 0.66) {
  ctx.fillStyle = `rgba(13,20,40,${alpha})`;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function text(str, x, y, size, color = '#f8f9fa', align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(10,14,30,0.55)';
  ctx.fillText(str, x + 1.5, y + 1.5);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function renderHUD() {
  if (state.mode === 'title') return;
  const pos = playerPosition();
  const lap = lapOf(player.progress);

  // Lap and clocks, top left.
  panel(16, 14, 212, 92);
  text(`LAP ${lap}/${TOTAL_LAPS}`, 32, 40, 27, '#ffd166');
  text(`Time ${fmtTime(state.raceTime)}`, 32, 70, 16, '#eef4ff', 'left', 600);
  text(`Best ${fmtTime(player.bestLap)}`, 132, 70, 16, '#a8dadc', 'left', 600);
  text(cornerName((player.progress % TRACK_LEN) / TRACK_LEN), 32, 92, 13.5, '#cdb4db', 'left', 600);

  // Position, top centre.
  panel(W / 2 - 78, 14, 156, 76);
  text(`${ordinal(pos)}`, W / 2 - 12, 52, 44, pos === 1 ? '#ffd166' : '#f8f9fa', 'center', 900);
  text('/ 8', W / 2 + 42, 58, 20, '#a8dadc', 'center', 700);

  // Minimap, top right.
  const mapW = 176;
  const mapH = 118;
  const mapX = W - mapW - 16;
  const mapY = 14;
  panel(mapX, mapY, mapW, mapH, 0.55);
  const cx = mapX + mapW / 2;
  const cy = mapY + mapH / 2 + 4;
  const scale = 56;
  ctx.strokeStyle = 'rgba(248,249,250,0.85)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  minimap.forEach((p, i) => {
    const px = cx + p.x * scale;
    const py = cy + p.y * scale;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(74,78,105,0.9)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  for (const r of rivals) {
    const p = minimapAt(minimap, (r.progress % TRACK_LEN) / TRACK_LEN);
    ctx.fillStyle = r.body;
    ctx.beginPath();
    ctx.arc(cx + p.x * scale, cy + p.y * scale, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  const pp = minimapAt(minimap, (player.progress % TRACK_LEN) / TRACK_LEN);
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.arc(cx + pp.x * scale, cy + pp.y * scale, 6.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#14213d';
  ctx.lineWidth = 2;
  ctx.stroke();
  text('LANTERN BAY', cx, mapY + 15, 11.5, '#a8dadc', 'center', 800);

  // Item slot and coins, bottom left.
  const slot = 86;
  panel(16, H - slot - 16, slot + 118, slot, 0.7);
  ctx.strokeStyle = player.item ? '#ffd166' : 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(26, H - slot - 6, slot - 20, slot - 20, 12);
  ctx.stroke();
  const shownItem = player.item || (player.rouletteUntil > state.raceTime
    ? ITEM_KEYS[Math.floor(state.t * 14) % ITEM_KEYS.length]
    : null);
  if (shownItem) {
    text(ITEMS[shownItem].icon, 26 + (slot - 20) / 2, H - slot - 6 + (slot - 20) / 2 - 4, 34, '#fff', 'center');
    text(player.item ? ITEMS[player.item].label.split(' ')[0] : '…', 26 + (slot - 20) / 2, H - 29, 11.5, '#ffd166', 'center', 800);
  } else {
    text('ITEM', 26 + (slot - 20) / 2, H - slot / 2 - 16, 13, 'rgba(255,255,255,0.55)', 'center', 800);
    text('drive through', 26 + (slot - 20) / 2, H - 40, 10.5, 'rgba(255,255,255,0.45)', 'center', 600);
    text('a gold crate', 26 + (slot - 20) / 2, H - 27, 10.5, 'rgba(255,255,255,0.45)', 'center', 600);
  }
  text(`🪙 ${player.coins}`, 116, H - 66, 22, '#ffd60a');
  text(`${player.coinBank}/20 to boost`, 116, H - 38, 13, '#eef4ff', 'left', 600);
  if (player.shieldUntil > state.raceTime) text('🫧 shield', 116, H - 92, 14, '#90e0ef');
  if (player.magnetUntil > state.raceTime) text('🧲 magnet', 116, H - 92, 14, '#ffb3c6');

  // Speedometer, bottom right.
  const sx = W - 108;
  const sy = H - 96;
  panel(W - 204, H - 150, 188, 134, 0.6);
  const kmh = Math.round(player.speed / MAX_SPEED * 118);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(sx, sy, 56, Math.PI * 0.85, Math.PI * 2.15);
  ctx.stroke();
  ctx.strokeStyle = player.boostUntil > state.raceTime ? '#fb8500' : '#06d6a0';
  ctx.beginPath();
  ctx.arc(sx, sy, 56, Math.PI * 0.85, Math.PI * 0.85 + clamp(player.speed / BOOST_SPEED, 0, 1) * Math.PI * 1.3);
  ctx.stroke();
  text(String(kmh), sx, sy - 4, 36, '#f8f9fa', 'center', 900);
  text('km/h', sx, sy + 24, 13, '#a8dadc', 'center', 700);

  // Drift charge.
  if (player.drifting || player.driftCharge > 0) {
    const bw = 190;
    panel(W / 2 - bw / 2 - 8, H - 52, bw + 16, 34, 0.55);
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.beginPath();
    ctx.roundRect(W / 2 - bw / 2, H - 42, bw, 12, 6);
    ctx.fill();
    ctx.fillStyle = player.driftCharge > 0.9 ? '#4cc9f0' : '#ffd166';
    ctx.beginPath();
    ctx.roundRect(W / 2 - bw / 2, H - 42, bw * clamp(player.driftCharge / 1.2, 0, 1), 12, 6);
    ctx.fill();
    text('DRIFT', W / 2, H - 52 + 8, 10.5, '#eef4ff', 'center', 800);
  }

  // Centre message and the radio ticker.
  if (state.message && state.t < state.messageUntil) {
    const size = state.message.length > 34 ? 27 : 38;
    text(state.message, W / 2, H * 0.30, size, '#fff3d6', 'center', 900);
  }
  if (state.radio && state.t < state.radioUntil) {
    const label = `RADIO · ${state.radio}`;
    ctx.font = '600 15px system-ui, sans-serif';
    const tw = ctx.measureText(label).width + 30;
    panel(W / 2 - tw / 2, 104, tw, 32, 0.55);
    text(label, W / 2, 121, 15, '#eef4ff', 'center', 600);
  }
}

function button(x, y, w, h, label, action, primary = false, selected = false) {
  state.buttons.push({ x, y, w, h, action });
  ctx.fillStyle = primary ? '#e63946' : selected ? '#ffd166' : 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = selected ? '#fff3d6' : 'rgba(255,255,255,0.4)';
  ctx.lineWidth = selected ? 2.5 : 1.2;
  ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, primary ? 21 : 16, selected ? '#14213d' : '#f8f9fa', 'center', 800);
}

function renderTitle() {
  // A soft vignette so the panel text sits over the grid scene.
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(13,20,40,0.42)');
  grad.addColorStop(0.55, 'rgba(13,20,40,0.08)');
  grad.addColorStop(1, 'rgba(13,20,40,0.5)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  text('🏮 LANTERN BAY', W / 2, H * 0.115, clamp(W * 0.052, 38, 68), '#fff3d6', 'center', 900);
  text('G R A N D   P R I X', W / 2, H * 0.115 + clamp(W * 0.04, 32, 52), clamp(W * 0.026, 20, 34), '#ffd166', 'center', 900);
  text('Three laps around the festival bay · eight karts · one trophy', W / 2, H * 0.115 + clamp(W * 0.075, 62, 96), 17, '#eef4ff', 'center', 600);

  const pw = Math.min(620, W - 40);
  const px = W / 2 - pw / 2;
  const py = H - 300;
  panel(px, py, pw, 284, 0.64);
  const lines = [
    ['Drive', '↑ / W accelerate · ↓ / S brake · ← → steer (or hold the mouse)'],
    ['Drift', 'hold Shift through a bend, release for a boost'],
    ['Items', 'gold crates hold a chilli, bubble, oil slick or magnet — Space to use'],
    ['Coins', 'every 20 coins fires a bonus boost'],
  ];
  lines.forEach(([head, body], i) => {
    text(head, px + 26, py + 34 + i * 30, 15.5, '#ffd166', 'left', 800);
    text(body, px + 92, py + 34 + i * 30, 15, '#eef4ff', 'left', 600);
  });

  const bw = (pw - 52 - 20) / 3;
  DIFFICULTIES.forEach((d, i) => {
    button(px + 26 + i * (bw + 10), py + 152, bw, 40, `${i + 1} · ${d.label}`,
      () => { state.difficulty = i; }, false, state.difficulty === i);
  });
  button(px + 26, py + 206, pw - 52, 50, '🏁  Start the race  (Enter)', () => startCountdown(), true);
}

function renderCountdown() {
  const n = Math.ceil(state.countdown - 0.6);
  // Start lights.
  const cx = W / 2;
  const cy = H * 0.24;
  panel(cx - 118, cy - 42, 236, 84, 0.8);
  for (let i = 0; i < 3; i++) {
    const lit = n <= 3 - i && n > 0;
    ctx.fillStyle = n === 0 ? '#06d6a0' : lit ? '#e63946' : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(cx - 64 + i * 64, cy, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  text(n > 0 ? String(n) : 'GO!', cx, cy + 78, 64, n > 0 ? '#fff3d6' : '#06d6a0', 'center', 900);
  text('Hold ↑ to rev — eighth on the grid, seven karts to pass', cx, cy + 128, 16.5, '#eef4ff', 'center', 600);
}

function renderResults() {
  if (state.t < state.finishShownAt && !state.shot) return;
  const order = state.results.length ? state.results : standings();
  const pos = order.indexOf(player) + 1;
  const pw = Math.min(560, W - 40);
  const px = W / 2 - pw / 2;
  const py = Math.max(70, H / 2 - 272);
  panel(px, py, pw, 492, 0.86);
  text(pos === 1 ? '🏆 You win the Lantern Bay Grand Prix!' : `🏁 Finished ${ordinal(pos)} of 8`,
    W / 2, py + 42, pos === 1 ? 27 : 31, '#fff3d6', 'center', 900);
  text(`${DIFFICULTIES[state.difficulty].label} · your time ${fmtTime(player.finishTime)} · best lap ${fmtTime(player.bestLap)} · 🪙 ${player.coins}`,
    W / 2, py + 76, 15, '#a8dadc', 'center', 600);

  order.forEach((kart, i) => {
    const y = py + 116 + i * 40;
    const isPlayer = kart === player;
    if (isPlayer) {
      ctx.fillStyle = 'rgba(255,209,102,0.2)';
      ctx.beginPath();
      ctx.roundRect(px + 18, y - 18, pw - 36, 36, 10);
      ctx.fill();
    }
    text(ordinal(i + 1), px + 58, y, 18, i === 0 ? '#ffd166' : '#eef4ff', 'center', 900);
    ctx.fillStyle = kart.body;
    ctx.beginPath();
    ctx.arc(px + 104, y, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    text(isPlayer ? 'You' : kart.name, px + 128, y, 18, isPlayer ? '#ffd166' : '#f8f9fa', 'left', 800);
    const detail = kart.finished
      ? fmtTime(kart.finishTime)
      : `+${((RACE_LEN - kart.progress) / 9000).toFixed(1)}s behind`;
    text(detail, px + pw - 34, y, 16, '#cdb4db', 'right', 600);
  });

  button(W / 2 - 170, py + 438, 340, 44, '↻  Race again  (R)', () => { resetRace(); state.mode = 'title'; }, true);
}

function renderPaused() {
  ctx.fillStyle = 'rgba(10,14,30,0.55)';
  ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 230, H / 2 - 130, 460, 260, 0.88);
  text('⏸ Paused', W / 2, H / 2 - 82, 36, '#fff3d6', 'center', 900);
  text('↑↓←→ / WASD drive · Shift drift · Space item', W / 2, H / 2 - 34, 16, '#eef4ff', 'center', 600);
  text('P or Esc resume · M sound on/off', W / 2, H / 2 - 6, 16, '#eef4ff', 'center', 600);
  button(W / 2 - 140, H / 2 + 28, 280, 46, 'Resume', () => togglePause(), true);
}

function render() {
  state.buttons = [];
  drawBackground();
  renderRoad();
  renderPlayerKart();
  for (const p of state.particles) {
    ctx.globalAlpha = clamp(1 - p.life / p.ttl, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  renderHUD();
  if (state.mode === 'title') {
    renderTitle();
  } else if (state.mode === 'countdown') {
    renderCountdown();
  } else if (state.mode === 'finished') {
    renderResults();
  } else if (state.mode === 'paused') {
    renderPaused();
  }
}

// ------------------------------------------------------- screenshot poses
// ?shot=grid|race|item|finish stages a deterministic scene for the entry
// screenshots: real rendering of the game's own code, posed where the
// photograph wants it. Normal play never takes this path.
function applyShot(name) {
  resetRace();
  state.shot = name;
  state.t = 12.4;
  if (name === 'grid') {
    state.mode = 'title';
    state.difficulty = 1;
    player.x = 0;
    rivals.forEach((r, i) => {
      r.progress = 520 + Math.floor(i / 2) * 620;
      r.x = i % 2 === 0 ? -0.48 : 0.48;
    });
  } else if (name === 'race') {
    state.mode = 'race';
    state.raceTime = 27.5;
    player.progress = TRACK_LEN + SEG_LEN * 302;
    player.x = -0.28;
    player.speed = 10400;
    player.coins = 34;
    player.coinBank = 14;
    player.item = 'chilli';
    player.boostUntil = state.raceTime + 2;
    player.lapStart = 13.9;
    player.bestLap = 13.8;
    const gaps = [720, 1650, 2700, -1400, -3200, -5600, -8400];
    rivals.forEach((r, i) => {
      r.progress = player.progress + gaps[i];
      r.x = [-0.5, 0.42, -0.1, 0.3, -0.6, 0.15, -0.35][i];
      r.speed = 9900;
      if (i === 0) r.boostUntil = state.raceTime + 2;
    });
    say('Drift boost!', 9);
    radio('Harbour Straight: you run 4th of 8, Pippa just ahead.');
    state.radioUntil = state.t + 99;
    state.messageUntil = state.t + 99;
  } else if (name === 'item') {
    state.mode = 'race';
    state.raceTime = 9.6;
    player.progress = SEG_LEN * 143;
    player.x = 0.08;
    player.speed = 9200;
    player.coins = 18;
    player.coinBank = 18;
    player.item = 'bubble';
    player.shieldUntil = state.raceTime + 8;
    player.lapStart = 0;
    player.bestLap = null;
    const gaps = [1500, 2900, -1800, -4200, -7000, -9800, -13000];
    rivals.forEach((r, i) => {
      r.progress = player.progress + gaps[i];
      r.x = [0.45, -0.4, 0.2, -0.55, 0.5, -0.2, 0.35][i];
      r.speed = 9600;
    });
    state.oils.push({ progress: player.progress + SEG_LEN * 14, x: 0.42, owner: 'Marlo', born: state.raceTime - 2 });
    say('Bubble shield up — oil ahead!', 9);
    radio('Lighthouse Climb: gold crates ahead, mind the oil.');
    state.radioUntil = state.t + 99;
    state.messageUntil = state.t + 99;
  } else if (name === 'finish') {
    state.mode = 'finished';
    state.raceTime = 41.5;
    player.progress = RACE_LEN + 900;
    player.x = 0.1;
    player.speed = 4200;
    player.coins = 58;
    player.bestLap = 13.6;
    player.finished = true;
    player.finishTime = 41.5;
    const gaps = [-2600, -5100, -8300, -12400, -16900, -22100, -28400];
    rivals.forEach((r, i) => {
      r.progress = RACE_LEN + gaps[i];
      r.x = [-0.45, 0.4, -0.15, 0.55, -0.6, 0.2, -0.3][i];
      r.speed = 8800;
      if (i < 2) {
        r.finished = true;
        r.finishTime = 41.5 + (i + 1) * 1.7;
      }
    });
    state.results = standings();
    state.finishShownAt = 0;
    confetti();
    for (const p of state.particles) { p.y += H * 0.35; p.life = p.ttl * 0.3; }
  } else {
    state.shot = null;
    return false;
  }
  return true;
}

const shotName = new URLSearchParams(window.location.search).get('shot');
if (shotName) applyShot(shotName);

// Exposed for play-testing tools; the game itself never reads it back.
window.LanternBay = { state, player, get rivals() { return rivals; }, startCountdown, useItem, TRACK_LEN, RACE_LEN };

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (state.shot) {
    state.t += dt * 0.35; // gentle bobbing and wheel-turning for the photo
    for (const p of state.particles) {
      p.life += dt * 0.35;
      p.x += p.vx * dt * 0.35;
      p.y += p.vy * dt * 0.35;
      p.vy += p.gravity * dt * 0.35;
    }
  } else if (state.mode !== 'paused') {
    update(dt);
  }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
