// The trailer, shot by shot. Runs the real game on a controlled clock (so every
// run gives the same frames), plays the minigames with small bots, and composes
// each 1920x1080 frame: the game canvas with zooms, shakes and text on top.
//
// Query parameters:
//   only=name1,name2   render just these shots (frame numbers stay global)
//   stride=N           export every Nth frame only (quick preview)

// ------------------------------------------------------------------ controlled clock
// Must be installed before Phaser loads: tweens read Date.now(), the rest gets
// its time from game.step() below.
const FPS = 60;
const DT = 1000 / FPS;
let vnow = 0;
const realSetTimeout = window.setTimeout.bind(window);
const T0 = 1780000000000;
Date.now = () => T0 + Math.floor(vnow);
performance.now = () => 5000 + vnow;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let gameRand = mulberry32(20261203);
Math.random = () => gameRand();
/** Separate dice for camera shake and glitches, so effects never change what the game does. */
const fx = mulberry32(7);

const SERVER = 'http://127.0.0.1:5299';
const params = new URLSearchParams(location.search);
const ONLY = params.get('only') ? params.get('only').split(',') : null;
const STRIDE = Number(params.get('stride') || 1);

const post = (path, body) => fetch(SERVER + path, { method: 'POST', body }).catch(() => {});
const log = (msg) => post('/log', String(msg));
const fail = (msg) => {
  const e = document.getElementById('err');
  e.style.display = 'block';
  e.textContent += msg + '\n';
  log('FEIL: ' + msg);
};
window.addEventListener('error', (ev) => fail(`${ev.message} @ ${(ev.filename || '').split('/').pop()}:${ev.lineno}`));
window.addEventListener('unhandledrejection', (ev) => fail(String((ev.reason && ev.reason.stack) || ev.reason)));

// ------------------------------------------------------------------ the game
await import('/src/main.ts');
const Phaser = (await import('phaser')).default;
const flow = await import('/src/core/flow.ts');
const { state } = await import('/src/core/GameState.ts');
const { MINIGAMES } = await import('/src/data/minigames.ts');
const { LORE } = await import('/src/data/lore.ts');
const { DAY_TWISTS } = await import('/src/data/dayTwists.ts');
const { Audio } = await import('/src/audio/Audio.ts');

const game = window.game;
const mgr = game.scene;
const sleepReal = (ms) => new Promise((r) => realSetTimeout(r, ms));

// Timers the game sets (the pause before the day changes) follow the same clock.
const timers = [];
let timerId = 1;
function installTimers() {
  window.setTimeout = (fn, ms = 0, ...args) => {
    const id = timerId++;
    timers.push({ id, at: vnow + Math.max(0, ms), fn, args });
    return id;
  };
  window.clearTimeout = (id) => {
    const k = timers.findIndex((t) => t.id === id);
    if (k >= 0) timers.splice(k, 1);
  };
}
function runTimers() {
  for (let k = 0; k < timers.length; ) {
    if (timers[k].at <= vnow) {
      const t = timers.splice(k, 1)[0];
      if (typeof t.fn === 'function') t.fn(...t.args);
    } else k++;
  }
}

/** Advance the game n frames. */
function step(n = 1) {
  for (let i = 0; i < n; i++) {
    vnow += DT;
    runTimers();
    game.step(5000 + vnow, DT);
  }
}

// Sounds are not played here. Every sound the game asks for is written down with
// its time in the film instead, and mixed in afterwards from recordings.
const cues = [];
/** True only while frames are being filmed: sounds from staging a shot are not part of the film. */
let filming = false;
let filmFrame = 0;
const now = () => filmFrame / FPS;
Audio.sfx = (name) => {
  if (filming) cues.push({ t: +now().toFixed(3), clip: `game_${name}` });
};
Audio.playMusic = () => {};
Audio.stopMusic = () => {};
Audio.setIntensity = () => {};
/** A trailer sound (boom, whoosh, voice line) at the current film time, plus an offset in seconds. */
const cue = (clip, offset = 0, gain = 1) => cues.push({ t: +(now() + offset).toFixed(3), clip, gain });

// Boot: step by hand until the menu is up, then stop the game's own loop for good.
while (!game.isRunning) await sleepReal(10);
game.loop.sleep();
while (!mgr.isActive('Menu')) {
  await sleepReal(30);
  step(2);
}
await Promise.all([document.fonts.load('40px "Press Start 2P"'), document.fonts.load('40px "VT323"')]);
installTimers();

// ------------------------------------------------------------------ scene helpers
function stopAll() {
  for (const s of mgr.getScenes(false)) {
    const key = s.scene.key;
    if (mgr.isActive(key) || mgr.isPaused(key) || mgr.isSleeping(key)) mgr.stop(key);
  }
  timers.length = 0;
  state.day = null;
  state.setPaused(false);
}

function newRun(day = 1, character = 'torstein') {
  stopAll();
  state.startRun(character, 'normal');
  state.run.day = day;
  for (const k of Object.keys(MINIGAMES)) state.tutorialsSeen.add(k);
  state.tutorialsSeen.add('twist:thorvald');
}

/** A fresh day in the office. Nobody interrupts unless the shot says so. */
function office(day = 1, twistId = null) {
  newRun(day);
  const twist = DAY_TWISTS.find((t) => t.id === twistId) || null;
  state.run.plan = { day, twist, watcher: null };
  flow.beginDay();
  step(12);
  const sc = mgr.getScene('Office');
  sc.grace = 999;
  return sc;
}

const GIVER = {
  'find-bug': 'customer', rollback: 'customer', 'ship-final': 'customer',
  'code-review': 'techlead', 'merge-conflict': 'techlead', 'fix-tests': 'techlead',
  'which-final': 'pm', 'name-version': 'pm', 'space-shooter': 'customer',
};
const ROLE = { customer: 'Rune (Kunden)', techlead: 'Gunnar (Tech lead)', pm: 'Ingrid (Prosjektleder)' };

/** Open a minigame over the office, the way taking an issue does. */
function minigame(key, level, opts = {}) {
  const sc = office(opts.day || 1);
  const giver = GIVER[key];
  const lines = LORE.people[giver].issueLines[key === 'space-shooter' ? 'find-bug' : key] || [];
  state.day.inMinigame = true;
  sc.scene.pause();
  mgr.start(MINIGAMES[key].sceneKey, {
    key,
    level,
    hint: opts.hint || 'none',
    timeLimit: opts.time || 20,
    twist: opts.twist || null,
    giverLabel: ROLE[giver],
    giverName: LORE.people[giver].name,
    issueLine: lines[0] || '',
    issueNumber: opts.number || 142,
    onComplete: (result) => {
      if (!state.day) return;
      state.day.inMinigame = false;
      state.applyMinigameResult(level, result);
      if (state.day && state.day.running) sc.scene.resume();
    },
  });
  step(2);
  return mgr.getScene(MINIGAMES[key].sceneKey);
}

/** Run something with the game's dice fixed to one value (to stage a specific outcome). */
function withRandom(value, fn) {
  const saved = Math.random;
  Math.random = () => value;
  try {
    return fn();
  } finally {
    Math.random = saved;
  }
}

// ------------------------------------------------------------------ drawing
const out = document.getElementById('out');
const ctx = out.getContext('2d');
const W = 1920;
const H = 1080;
const scratch = document.createElement('canvas');
scratch.width = W;
scratch.height = H;
const sctx = scratch.getContext('2d');

const C = { bg: '#0d0e17', panel: '#1b1d2e', ink: '#f4efe1', muted: '#9aa0b8', accent: '#5ad1ff', good: '#6ee07a', bad: '#ff5a5f', warn: '#ffc857' };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * clamp(t, 0, 1) + 2, 3) / 2);
const lerp = (a, b, t) => a + (b - a) * t;

/**
 * Draw the game canvas over the whole frame. `zoom` crops around the point
 * (fx, fy), given as fractions of the game screen; `shake` is in output pixels.
 */
function G(o = {}) {
  const zoom = o.zoom || 1;
  const sw = 960 / zoom;
  const sh = 540 / zoom;
  const sx = clamp((o.fx ?? 0.5) * 960 - sw / 2, 0, 960 - sw);
  const sy = clamp((o.fy ?? 0.5) * 540 - sh / 2, 0, 540 - sh);
  const s = o.shake || 0;
  const dx = s ? (fx() - 0.5) * 2 * s : 0;
  const dy = s ? (fx() - 0.5) * 2 * s : 0;
  ctx.globalAlpha = 1;
  if (!o.keep) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
  }
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = o.alpha ?? 1;
  ctx.drawImage(game.canvas, sx, sy, sw, sh, dx - s, dy - s, W + 2 * s, H + 2 * s);
  ctx.globalAlpha = 1;
}

function flash(alpha, color = '#ffffff') {
  if (alpha <= 0) return;
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;
}

/** Split the finished frame into colour channels and pull them apart sideways. */
function rgbSplit(px) {
  if (px <= 0) return;
  sctx.globalCompositeOperation = 'source-over';
  sctx.drawImage(out, 0, 0);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  const tint = document.createElement('canvas');
  tint.width = W;
  tint.height = H;
  const t = tint.getContext('2d');
  for (const [color, dx] of [['#ff0000', -px], ['#00ff00', 0], ['#0000ff', px]]) {
    t.globalCompositeOperation = 'source-over';
    t.drawImage(scratch, 0, 0);
    t.globalCompositeOperation = 'multiply';
    t.fillStyle = color;
    t.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(tint, dx, 0);
  }
  ctx.globalCompositeOperation = 'source-over';
}

/** Tear a few horizontal bands of the finished frame sideways. */
function tear(amount, bands = 6) {
  if (amount <= 0) return;
  sctx.globalCompositeOperation = 'source-over';
  sctx.drawImage(out, 0, 0);
  for (let i = 0; i < bands; i++) {
    const y = Math.floor(fx() * H);
    const h = 8 + Math.floor(fx() * 70);
    const dx = Math.round((fx() - 0.5) * 2 * amount);
    ctx.drawImage(scratch, 0, y, W, h, dx, y, W, h);
  }
}

function scanlines(alpha = 0.16) {
  ctx.fillStyle = `rgba(0,0,0,${alpha})`;
  for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);
}

function vignette(strength = 0.55) {
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,0,${strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function card(color = C.bg) {
  ctx.globalAlpha = 1;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, W, H);
}

const pixelFont = (size) => `${size}px "Press Start 2P"`;
const termFont = (size) => `${size}px "VT323"`;

function text(str, x, y, o = {}) {
  ctx.save();
  ctx.font = o.font || termFont(o.size || 48);
  ctx.textAlign = o.align || 'center';
  ctx.textBaseline = o.baseline || 'middle';
  // Without this the font joins "fi" into one glyph, and "final" loses a letter width.
  ctx.textRendering = 'optimizeSpeed';
  ctx.globalAlpha = o.alpha ?? 1;
  if (o.shadow !== false) {
    ctx.fillStyle = o.shadowColor || '#000';
    const d = o.shadow || Math.max(2, Math.round((o.size || 48) / 16));
    ctx.fillText(str, x + d, y + d);
  }
  ctx.fillStyle = o.color || C.ink;
  ctx.fillText(str, x, y);
  const w = ctx.measureText(str).width;
  ctx.restore();
  return w;
}

/**
 * A word slammed onto the frame: pixel font on a dark band, scaling in fast.
 * `k` is the number of frames since it appeared.
 */
function slam(str, k, o = {}) {
  if (k < 0) return;
  const size = o.size || 84;
  const y = o.y ?? 930;
  const color = o.color || C.warn;
  const s = 1 + 1.1 * Math.pow(Math.max(0, 1 - k / 7), 3);
  const a = Math.min(1, (k + 1) / 3);
  ctx.save();
  ctx.translate(W / 2 + (o.dx || 0), y);
  ctx.rotate(o.rot ?? -0.02);
  ctx.scale(s, s);
  ctx.font = pixelFont(size);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(str).width;
  ctx.globalAlpha = 0.9 * a;
  ctx.fillStyle = C.bg;
  ctx.fillRect(-w / 2 - 44, -size * 0.9, w + 88, size * 1.8);
  ctx.globalAlpha = a;
  ctx.fillStyle = color;
  ctx.fillRect(-w / 2 - 44, size * 0.9 - 10, w + 88, 10);
  ctx.fillRect(-w / 2 - 44, -size * 0.9, w + 88, 10);
  ctx.fillStyle = '#000';
  ctx.fillText(str, 7, 9);
  ctx.fillStyle = color;
  ctx.fillText(str, 0, 2);
  ctx.restore();
}

/** Subtitle for a spoken Norwegian line. */
function caption(who, str, o = {}) {
  const y = o.y ?? 960;
  const size = o.size || 60;
  const h = Math.round(size * 1.5);
  ctx.save();
  ctx.font = termFont(size);
  ctx.textRendering = 'optimizeSpeed';
  const w = ctx.measureText(str).width;
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = C.bg;
  ctx.fillRect(W / 2 - w / 2 - 40, y - h / 2, w + 80, h);
  ctx.fillStyle = C.bad;
  ctx.fillRect(W / 2 - w / 2 - 40, y - h / 2, 10, h);
  ctx.restore();
  text(who, W / 2 - w / 2 - 26, y - h / 2 - 30, { font: pixelFont(Math.round(size * 0.36)), align: 'left', color: C.bad });
  text(str, W / 2, y, { size, color: C.ink });
}

function portrait(key, x, y, size) {
  if (!game.textures.exists(key)) return;
  const img = game.textures.get(key).getSourceImage();
  const side = Math.min(img.width, img.height);
  const sx = (img.width - side) / 2;
  const sy = img.height > img.width ? (img.height - side) * 0.15 : 0;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, sx, sy, side, side, x, y, size, size);
}

// ------------------------------------------------------------------ export
const pending = [];
async function exportFrame(index) {
  const blob = await new Promise((r) => out.toBlob(r, 'image/png'));
  pending.push(fetch(`${SERVER}/frame/${index}`, { method: 'POST', body: blob }));
  if (pending.length >= 6) {
    await Promise.all(pending);
    pending.length = 0;
  }
}

// ------------------------------------------------------------------ the shots
const shots = [];
/** setup() stages the scene (not filmed) and may return an object the frames share. */
function shot(name, seconds, setup, frame) {
  shots.push({ name, frames: Math.round(seconds * FPS), setup, frame });
}

// ---- 1. Cold open: the filename that is never final.
const NAMES = ['final.zip', 'final_v2.zip', 'final_v2_FINAL.zip', 'final_v2_FINAL_ekte.zip', 'final_v2_FINAL_ekte_2.zip', 'final_v2_FINAL_ekte_3.zip'];
const NAME_AT = [0.25, 1.6, 2.8, 3.7, 4.45, 4.8];
shot('cold', 5.2, () => {
  cue('vo_n1', 0.2);
  cue('riser', 2.25, 0.8);
  cue('glitch', 5.0, 0.9);
}, (i, n) => {
  const t = i / FPS;
  let cur = 0;
  for (let k = 0; k < NAMES.length; k++) if (t >= NAME_AT[k]) cur = k;
  const since = t - NAME_AT[cur];
  const shake = cur >= 3 ? (cur - 2) * 3 + since * 6 : 0;
  card(C.bg);
  ctx.save();
  ctx.translate((fx() - 0.5) * shake, (fx() - 0.5) * shake);

  text('ENDELIG KONSULT AS', 96, 92, { font: pixelFont(26), align: 'left', color: C.muted, shadow: false });
  // The workday runs out while the name grows.
  const minutes = 480 + Math.floor((480 * i) / n / 5) * 5;
  const clock = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  text(clock, W - 96, 92, { font: pixelFont(44), align: 'right', color: minutes >= 930 ? C.bad : C.ink, shadow: false });
  text('FRIST 16:00', W - 96, 140, { font: pixelFont(18), align: 'right', color: C.muted, shadow: false });

  // Older names slide up, struck out.
  const slide = easeOut(since / 0.14);
  for (let k = 0; k < cur; k++) {
    const age = cur - k - 1 + slide;
    const y = 586 - 104 * age - 64;
    const a = clamp(0.66 - age * 0.14, 0, 1);
    if (a <= 0) continue;
    const w = text(NAMES[k], W / 2, y, { size: 84, color: C.muted, alpha: a, shadow: false });
    ctx.globalAlpha = a;
    ctx.fillStyle = C.bad;
    ctx.fillRect(W / 2 - w / 2 - 14, y - 2, w + 28, 5);
    ctx.globalAlpha = 1;
  }
  // The current name: what it shares with the last one stays, the rest is typed on.
  let common = 0;
  if (cur > 0) while (common < NAMES[cur].length && NAMES[cur][common] === NAMES[cur - 1][common]) common++;
  const shown = NAMES[cur].slice(0, Math.max(0, common + Math.floor(since * 38)));
  const block = Math.floor(t * 5) % 2 === 0 ? '█' : ' ';
  ctx.font = termFont(168);
  ctx.textRendering = 'optimizeSpeed';
  const full = ctx.measureText(NAMES[cur]).width;
  text('>', W / 2 - full / 2 - 84, 586, { size: 168, color: C.accent });
  text(shown + block, W / 2 - full / 2, 586, { size: 168, align: 'left', color: C.warn });
  text('Lagre som ...', W / 2 - full / 2, 706, { size: 52, align: 'left', color: C.muted, shadow: false });
  ctx.restore();

  scanlines(0.18);
  vignette(0.6);
  if (cur >= 4) rgbSplit(4 + since * 30);
  if (t > 5.0) {
    tear(180, 10);
    flash((t - 5.0) / 0.2);
  }
});

// ---- 2. Thorvald asks the only question he has.
shot('thorvald', 2.8, () => {
  stopAll();
  const saved = LORE.thorvald.onboarding;
  LORE.thorvald.onboarding = [LORE.thorvald.checkInLines[0]];
  mgr.start('Intro');
  LORE.thorvald.onboarding = saved;
  step(1);
  cue('boom', 0);
  cue('music_office', 0);
  cue('vo_t1', 0.2);
}, (i, n) => {
  step(1);
  G({ zoom: 1 + 0.07 * easeOut(i / n), fx: 0.46, fy: 0.6, shake: Math.max(0, 14 - i * 1.4) });
  flash(0.9 - i / 6);
});

// ---- 3. One consultant: whip across the three cards.
const CARD_X = [185, 480, 774];
shot('cards', 1.8, () => {
  stopAll();
  mgr.start('Menu');
  step(50);
  cue('vo_n2a', 0.05);
  cue('whoosh', 0, 0.7);
  cue('whoosh', 0.6, 0.7);
  cue('whoosh', 1.2, 0.7);
}, (i) => {
  step(1);
  const seg = Math.min(2, Math.floor(i / 36));
  const k = i - seg * 36;
  const from = seg === 0 ? CARD_X[0] - 260 : CARD_X[seg - 1];
  const x = lerp(from, CARD_X[seg], easeOut(k / 7));
  G({ zoom: 1.85 + 0.12 * (k / 36), fx: x / 960, fy: 0.53 });
  if (k < 5) {
    // Smear the whip with a few ghosts of where the camera just was.
    for (let g = 1; g <= 3; g++) {
      const gx = lerp(from, CARD_X[seg], easeOut((k - g * 0.6) / 7));
      G({ zoom: 1.85, fx: gx / 960, fy: 0.53, keep: true, alpha: 0.22 });
    }
  }
  slam('ÉN KONSULENT.', i - 8, { size: 80 });
});

// ---- 4. One deadline.
shot('deadline', 1.2, () => {
  newRun(1);
  mgr.start('DayTransition', { afterWin: false });
  step(55);
  cue('boom', 0, 0.6);
  cue('vo_n2b', 0.06);
}, (i, n) => {
  step(1);
  G({ zoom: 1.12 + 0.08 * (i / n), fx: 0.5, fy: 0.42, shake: Math.max(0, 8 - i) });
  flash(0.6 - i / 5);
  slam('ÉN FRIST.', i - 4, { size: 96 });
});

// ---- 5. The office: walk, and get caught.
shot('office', 2.7, () => {
  const sc = office(1);
  const thor = sc.npcById.get('thorvald');
  thor.x = 486;
  thor.y = 222;
  thor.routeIdx = 3;
  thor.routePause = 0;
  cue('vo_t2', 0.33);
  return { sc, thor };
}, (i, n, S) => {
  const k = S.sc.keys;
  if (i < 20) {
    // Double speed while walking: right, then up past the desk.
    const g = i * 2;
    k.D.isDown = g < 24;
    k.W.isDown = g >= 24;
    step(2);
  } else {
    k.D.isDown = false;
    k.W.isDown = false;
    if (i === 20) {
      state.startConversation('thorvald', LORE.thorvald.name, 'Bare en liten endring til! Det tar to minutter.');
      cue('game_caught');
    }
    step(1);
  }
  const z = i < 20 ? 1.25 : lerp(1.25, 1.36, easeOut((i - 20) / 10)) + 0.05 * ((i - 20) / (n - 20));
  G({ zoom: z, fx: 0.5, fy: lerp(0.52, 0.72, easeOut((i - 20) / 14)), shake: i >= 20 ? Math.max(0, 12 - (i - 20) * 1.2) : 0 });
  if (i >= 20) flash(0.5 - (i - 20) / 6, C.bad);
});

// ---- 6. Fix the bugs / dodge the boss / ship it.
shot('findbug', 0.9, () => {
  const mg = minigame('find-bug', 2);
  cue('vo_n3a', 0.05);
  cue('whoosh', 0, 0.6);
  return { mg, lines: [...mg.bugs.keys()].sort((a, b) => a - b) };
}, (i, n, S) => {
  if (i === 6) S.mg.moveCursor(S.lines[0], true);
  if (i === 12) S.mg.choose(S.lines[0]);
  if (i === 20) S.mg.moveCursor(S.lines[1], true);
  if (i === 26) S.mg.choose(S.lines[1]);
  step(1);
  G({ zoom: 1.2 - 0.06 * (i / n), fx: 0.5, fy: 0.52, shake: i === 12 || i === 26 ? 6 : 0 });
  slam('FIKS BUGGENE.', i - 2, { size: 80 });
});

shot('review', 0.6, () => {
  const mg = minigame('code-review', 1);
  for (let g = 0; g < 200; g++) {
    const row = mg.rows[mg.cur];
    if (row && mg.rowY(row) <= mg.windowBottom - 40) break;
    step(1);
  }
  return { mg };
}, (i, n, S) => {
  const mg = S.mg;
  if (i % 6 === 2) {
    const row = mg.rows[mg.cur];
    if (row && mg.rowY(row) <= mg.windowBottom - 20) mg.judge(!row.bad);
  }
  step(2);
  G({ zoom: 1.13, fx: 0.5, fy: 0.5 });
  slam('FIKS BUGGENE.', 99, { size: 80 });
});

shot('hide', 0.9, () => {
  const sc = office(1);
  const thor = sc.npcById.get('thorvald');
  thor.x = 610;
  thor.y = 220;
  thor.routeIdx = 3;
  thor.routePause = 0;
  cue('whoosh', 0, 0.6);
  cue('vo_n3b', 0.05);
  return { sc };
}, (i, n, S) => {
  if (i === 3) S.sc.startHide(S.sc.nearestDesk());
  step(2);
  G({ zoom: 1.7 - 0.1 * (i / n), fx: 0.45, fy: 0.56 });
  slam('UNNGÅ SJEFEN.', i - 2, { size: 80 });
});

shot('sayno', 0.5, () => {
  const sc = office(1);
  state.startConversation('pm', LORE.people.pm.name, LORE.people.pm.interruptLines[1]);
  step(50);
  return { sc };
}, (i) => {
  if (i === 5) {
    withRandom(0, () => state.sayNo());
    cue('game_select');
  }
  step(1);
  G({ zoom: 1.45, fx: 0.5, fy: 0.86, shake: i >= 5 ? Math.max(0, 10 - (i - 5) * 2) : 0 });
  slam('UNNGÅ SJEFEN.', 99, { size: 80, y: 150 });
});

shot('ship', 1.4, () => {
  const mg = minigame('ship-final', 1);
  for (let g = 0; g < 900 && mg.elapsed < mg.windowStart - 0.7; g++) step(1);
  cue('whoosh', 0, 0.6);
  cue('vo_n3c', 0.05);
  return { mg, at: -1 };
}, (i, n, S) => {
  const mg = S.mg;
  if (S.at < 0 && mg.inWindow) S.at = i;
  if (S.at >= 0 && i === S.at + 8) mg.press();
  step(1);
  const hit = S.at >= 0 ? i - (S.at + 8) : -1;
  G({ zoom: 1.15 + (hit >= 0 ? 0.1 * easeOut(hit / 8) : 0), fx: 0.5, fy: 0.5, shake: hit >= 0 ? Math.max(0, 10 - hit * 2) : 0 });
  if (hit >= 0) flash(0.5 - hit / 6, C.good);
  slam('LEVER FØR 16.', i - 2, { size: 80, y: 150 });
});

// ---- 7. Let ChatGPT do it. Thorvald turns around.
shot('chatgpt', 3.2, () => {
  LORE.thorvald.caughtLines = [LORE.thorvald.caughtLines.find((l) => l.includes('MITT')) || LORE.thorvald.caughtLines[0]];
  const mg = minigame('merge-conflict', 2, { twist: 'thorvald' });
  const tw = mg.twist;
  tw.phase = 'away';
  tw.phaseLeft = 620;
  return { mg, tw, caught: -1 };
}, (i, n, S) => {
  if (S.tw.key && i >= 5) S.tw.key.isDown = true;
  const before = S.mg.isFinished;
  step(1);
  if (!before && S.mg.isFinished && S.caught < 0) {
    S.caught = i;
    cue('boom', 0, 0.7);
    cue('vo_t3', 0.05);
  }
  const c = S.caught >= 0 ? i - S.caught : -1;
  if (c >= 0 && c < 34) {
    G({ zoom: lerp(2.3, 2.0, easeOut(c / 20)), fx: 0.77, fy: 0.78, shake: Math.max(0, 16 - c) });
    flash(0.7 - c / 8, C.bad);
  } else if (c >= 34 && c < 76) {
    const out = easeOut((c - 34) / 10);
    G({ zoom: lerp(2.0, 1.14, out), fx: lerp(0.77, 0.5, out), fy: lerp(0.78, 0.52, out) });
  } else if (c < 0) {
    G({ zoom: lerp(1.0, 1.35, easeInOut(i / 55)), fx: 0.55, fy: 0.72 });
  } else {
    G({ zoom: 1.15, fx: 0.5, fy: 0.3 });
  }
});

// ---- 8. Everything at once.
shot('shooter', 0.5, () => {
  const mg = minigame('space-shooter', 3);
  const S = { mg };
  for (let g = 0; g < 170; g++) {
    shooterBot(mg);
    step(1);
  }
  cue('whoosh', 0, 0.5);
  return S;
}, (i, n, S) => {
  shooterBot(S.mg);
  step(1);
  G({ zoom: 1.3, fx: 0.5, fy: 0.5, shake: 3 });
});
function shooterBot(mg) {
  if (mg.isFinished) return;
  let target = null;
  for (const b of mg.bugs) if (!target || b.y > target.y) target = b;
  const dx = target ? target.img.x - mg.shipX : 0;
  mg.leftHeld = dx < -8;
  mg.rightHeld = dx > 8;
  mg.fireHeld = true;
}

shot('merge', 0.4, () => ({ mg: minigame('merge-conflict', 3) }), (i, n, S) => {
  const mg = S.mg;
  if (i % 5 === 2) {
    const it = mg.items[mg.active];
    if (it) mg.pick(mg.active, it.goodLeft);
  }
  step(1);
  G({ zoom: 1.25, fx: 0.5, fy: 0.5 });
});

shot('tests', 0.4, () => {
  const mg = minigame('fix-tests', 3);
  for (let g = 0; g < 90; g++) {
    if (g % 30 === 29) testsBot(mg);
    step(1);
  }
  // Staged: several tests fail at once, so there is something to hammer on.
  for (const k of [1, 3, 5, 6, 10]) {
    mg.cells[k].red = true;
    mg.cells[k].fuse = 1.5;
  }
  mg.draw();
  cue('game_error');
  return { mg };
}, (i, n, S) => {
  if (i % 4 === 3) testsBot(S.mg);
  step(1);
  G({ zoom: 1.25, fx: 0.5, fy: 0.5 });
});
function testsBot(mg) {
  if (mg.isFinished) return;
  const k = mg.cells.findIndex((c) => c.red);
  if (k >= 0) mg.press(k);
}

shot('typing', 0.4, () => ({ mg: minigame('name-version', 3) }), (i, n, S) => {
  const mg = S.mg;
  if (i % 2 === 0 && !mg.isFinished && mg.pos < mg.target.length) mg.onKey({ key: mg.target[mg.pos], repeat: false });
  step(1);
  G({ zoom: 1.2, fx: 0.5, fy: 0.47 });
});

shot('build', 0.55, () => {
  const sc = office(2);
  state.day.progress = 0.55;
  step(4);
  cue('vo_t4', 0);
  return { sc };
}, (i) => {
  if (i === 1) withRandom(0.4, () => state.triggerRandomEvent());
  step(2);
  G({ zoom: 1.3, fx: 0.42, fy: 0.5, shake: Math.max(0, 14 - i) });
  flash(0.45 - i / 8, C.bad);
});

shot('scope', 0.45, () => {
  const sc = office(2);
  state.day.progress = 0.62;
  step(6);
  return { sc };
}, (i) => {
  if (i === 1) {
    withRandom(0, () => state.triggerRandomEvent());
    cue('glitch', 0, 0.8);
  }
  step(1);
  G({ zoom: 1.25, fx: 0.5, fy: 0.1, shake: Math.max(0, 18 - i * 1.5) });
  if (i < 6) rgbSplit(14 - i * 2);
});

shot('which', 0.35, () => ({ mg: minigame('which-final', 3) }), (i, n, S) => {
  const mg = S.mg;
  if (i < 10 && i % 2 === 0 && mg.sel !== mg.answer) mg.step(mg.answer > mg.sel ? 1 : -1);
  if (i === 11) mg.pick(mg.answer);
  step(1);
  G({ zoom: 1.2, fx: 0.5, fy: 0.5, shake: i === 11 ? 8 : 0 });
});

shot('mate', 0.4, () => {
  const sc = office(1);
  const m = sc.mates[0];
  m.wait = 0;
  sc.player.body.reset(m.npc.x + 36, m.npc.y + 4);
  step(20);
  cue('whoosh', 0, 0.5);
  return { sc, m };
}, (i, n, S) => {
  if (i === 3) S.sc.askMate(S.m);
  step(1);
  G({ zoom: 1.25, fx: 0.45, fy: 0.38 });
});

shot('pizza', 0.35, () => {
  const sc = office(1);
  sc.addFloorBooster('pizza', sc.player.x + 34, sc.player.y);
  step(24);
  return { sc };
}, (i, n, S) => {
  S.sc.keys.D.isDown = true;
  step(2);
  S.sc.keys.D.isDown = false;
  G({ zoom: 1.5, fx: 0.52, fy: 0.3 });
});

shot('twist', 0.35, () => {
  newRun(3);
  state.run.plan = { day: 3, twist: DAY_TWISTS.find((t) => t.id === 'teambuilding'), watcher: null };
  mgr.start('DayTransition', { afterWin: false });
  step(70);
  cue('boom', 0, 0.5);
}, (i) => {
  step(1);
  G({ zoom: 1.22, fx: 0.5, fy: 0.5, shake: Math.max(0, 10 - i * 2) });
  flash(0.5 - i / 5);
});

shot('clock', 0.45, () => {
  const sc = office(2);
  state.day.progress = 0.83;
  state.day.elapsed = 174.2;
  step(6);
  return { sc };
}, (i) => {
  step(3);
  G({ zoom: 2.3, fx: 0.62, fy: 0.05, shake: 4 });
});

// ---- 9. Delivered!
shot('delivered', 1.3, () => {
  const sc = office(1);
  state.day.progress = 0.86;
  step(8);
  return { sc };
}, (i) => {
  if (i === 4) state.applyMinigameResult(2, { success: true });
  step(1);
  if (i < 22) G({ zoom: 2.1, fx: 0.43, fy: 0.05 });
  else G({ zoom: 1.12, fx: 0.5, fy: 0.5, shake: Math.max(0, 12 - (i - 22) * 2) });
  if (i >= 22) flash(0.6 - (i - 22) / 6, C.good);
});

// ---- 10. ...and then it is tomorrow. And the day after.
const DAY_CUTS = [22, 18, 14, 11, 9, 7, 6, 5, 4];
shot('days', DAY_CUTS.reduce((a, b) => a + b, 0) / FPS, () => ({ seg: -1, left: 0 }), (i, n, S) => {
  if (S.left === 0) {
    S.seg++;
    S.left = DAY_CUTS[S.seg];
    filming = false;
    if (S.seg === 0) {
      newRun(2);
      mgr.start('DayTransition', { afterWin: true });
      step(40);
    } else {
      newRun(S.seg + 1);
      mgr.start('DayTransition', { afterWin: false });
      step(75);
    }
    filming = true;
    cue(S.seg === 0 ? 'game_success' : 'game_blip');
  }
  S.left--;
  step(1);
  const first = S.left === DAY_CUTS[S.seg] - 1;
  G({ zoom: 1.14 + S.seg * 0.03, fx: 0.5, fy: S.seg === 0 ? 0.46 : 0.42, shake: S.seg >= 3 ? S.seg * 1.5 : 0 });
  if (first) flash(0.35);
  if (S.seg >= 4) rgbSplit((S.seg - 3) * 3);
  if (S.seg >= 6) tear(60 + S.seg * 12, 5);
});

// ---- 11. You did a lousy job.
shot('gameover', 1.4, () => {
  newRun(9);
  state.run.score = 4270;
  state.run.tasksDone = 31;
  state.finishRun('time');
  mgr.start('GameOver');
  cue('boom', 0);
  cue('glitch', 0, 0.7);
}, (i, n) => {
  step(1);
  G({ zoom: 1.0 + 0.07 * easeOut(i / n), fx: 0.5, fy: 0.4, shake: Math.max(0, 20 - i * 1.4) });
  flash(0.8 - i / 6, C.bad);
  if (i < 8) rgbSplit(16 - i * 2);
  if (i >= n - 4) tear(220, 12);
});

// ---- 12. Silence.
shot('black', 0.4, () => cue('music_stop', 0), () => card('#000'));

// ---- 13. Title.
function titleCard(k, o = {}) {
  card(C.bg);
  // A faint grid, like the menu.
  ctx.fillStyle = 'rgba(90,209,255,0.05)';
  for (let x = 0; x < W; x += 64) ctx.fillRect(x, 0, 2, H);
  for (let y = 0; y < H; y += 64) ctx.fillRect(0, y, W, 2);
  const size = o.size || 100;
  const y = o.y ?? 520;
  const s = 1 + 1.6 * Math.pow(Math.max(0, 1 - k / 8), 3);
  ctx.save();
  ctx.translate(W / 2, y);
  ctx.scale(s, s);
  const cursor = Math.floor(k / 18) % 2 === 0 ? '_' : ' ';
  ctx.font = pixelFont(size);
  const w = ctx.measureText('THE FINAL OFFICE').width;
  text('THE FINAL OFFICE' + cursor, -w / 2, 0, { font: pixelFont(size), align: 'left', color: C.accent, shadowColor: '#1d4a66', shadow: Math.round(size / 11) });
  ctx.restore();
}

shot('title', 2.2, () => {
  cue('boom', 0);
  cue('vo_n4', 0.15);
}, (i) => {
  titleCard(i);
  if (i > 26) {
    text('ENDELIG KONSULT AS PRESENTERER', W / 2, 350, { font: pixelFont(30), color: C.muted, alpha: clamp((i - 26) / 10, 0, 1), shadow: false });
    const k = i - 40;
    if (k > 0) {
      const w = text('final_v2_FINAL_ekte.zip', W / 2, 700, { size: 88, color: C.muted, alpha: clamp(k / 8, 0, 1), shadow: false });
      if (k > 14) {
        ctx.fillStyle = C.bad;
        ctx.fillRect(W / 2 - w / 2 - 14, 698, (w + 28) * easeOut((k - 14) / 8), 7);
      }
    }
  }
  scanlines(0.16);
  vignette(0.55);
  flash(0.95 - i / 7);
  if (i < 10) rgbSplit(18 - i * 2);
  if (i % 47 === 30 || i % 47 === 31) tear(40, 3);
});

// ---- 14. End card.
const URL = 'mathildeolesen.github.io/hackjam-thefinaloffice';
shot('end', 3.7, () => {
  cue('music_menu', 0);
  cue('vo_n5', 0.2);
  cue('whoosh', 0, 0.6);
}, (i) => {
  const up = easeOut(i / 16);
  titleCard(99, { size: lerp(100, 92, up), y: lerp(520, 140, up) });
  const a = (from) => clamp((i - from) / 10, 0, 1);
  text('«Vi leverer den endelige versjonen. Igjen.»', W / 2, 262, { size: 76, color: C.ink, alpha: a(10) });
  // The three consultants.
  const keys = ['portrait-blazej', 'portrait-mathilde', 'portrait-torstein'];
  const names = ['BLAZEJ', 'MATHILDE', 'TORSTEIN'];
  const size = 270;
  keys.forEach((key, k) => {
    const al = a(18 + k * 6);
    if (al <= 0) return;
    const x = W / 2 - size / 2 + (k - 1) * 350;
    const y = 340 + (1 - easeOut((i - 18 - k * 6) / 10)) * 40;
    ctx.globalAlpha = al;
    ctx.fillStyle = C.accent;
    ctx.fillRect(x - 7, y - 7, size + 14, size + 14);
    ctx.fillStyle = C.panel;
    ctx.fillRect(x, y, size, size);
    portrait(key, x, y, size);
    ctx.globalAlpha = 1;
    text(names[k], x + size / 2, y + size + 38, { font: pixelFont(26), color: C.ink, alpha: al });
  });
  if (i > 50) {
    const blink = Math.floor((i - 50) / 20) % 2 === 0;
    slam('SPILL NÅ', i - 50, { size: 76, y: 800, rot: 0, color: blink ? C.warn : C.good });
  }
  text(URL, W / 2, 926, { size: 76, color: C.accent, alpha: a(62) });
  text('Laget til hackjam · Phaser 3 · all grafikk og musikk er kode', W / 2, 1012, { size: 44, color: C.muted, alpha: a(74), shadow: false });
  scanlines(0.14);
  vignette(0.5);
});

// ---- 15. One more thing.
shot('stinger', 2.1, () => {
  cue('music_stop', 0);
  cue('vo_t5', 0.35);
  cue('boom', 0.35, 0.8);
}, (i, n) => {
  card('#000');
  if (i < 21 || i >= n - 16) return;
  const k = i - 21;
  card('#2a0a10');
  ctx.save();
  ctx.translate((fx() - 0.5) * Math.max(0, 26 - k * 2), (fx() - 0.5) * Math.max(0, 26 - k * 2));
  const size = 800 + 70 * easeOut(k / 60);
  portrait('portrait-thorvald', W / 2 - size / 2, 20 - (size - 800) / 2, size);
  ctx.restore();
  vignette(0.75);
  caption('THORVALD', '«Er den ferdig NÅ?!»', { y: 950, size: 104 });
  flash(0.9 - k / 5, C.bad);
  if (k < 8) rgbSplit(20 - k * 2);
  scanlines(0.14);
});

// ------------------------------------------------------------------ render
const table = [];
let start = 0;
for (const sh of shots) {
  table.push({ name: sh.name, start, frames: sh.frames, t: +(start / FPS).toFixed(3) });
  start += sh.frames;
}
const total = start;
log(`trailer: ${shots.length} klipp, ${total} bilder, ${(total / FPS).toFixed(2)} s`);

for (let s = 0; s < shots.length; s++) {
  const sh = shots[s];
  const first = table[s].start;
  if (ONLY && !ONLY.includes(sh.name)) continue;
  // Cues given in setup() land on the first frame of the shot.
  filmFrame = first;
  filming = false;
  let shared;
  try {
    shared = (sh.setup ? sh.setup() : undefined) || {};
  } catch (e) {
    fail(`${sh.name} (oppsett): ${e && e.stack ? e.stack : e}`);
    continue;
  }
  filming = true;
  for (let i = 0; i < sh.frames; i++) {
    filmFrame = first + i;
    try {
      sh.frame(i, sh.frames, shared);
    } catch (e) {
      fail(`${sh.name} bilde ${i}: ${e && e.stack ? e.stack : e}`);
      break;
    }
    if (filmFrame % STRIDE === 0) await exportFrame(filmFrame);
  }
  filming = false;
  log(`${sh.name.padEnd(10)} ${String(first).padStart(5)}..${first + sh.frames - 1}  (${table[s].t.toFixed(2)} s)`);
}
await Promise.all(pending);
await post('/file/timeline.json', JSON.stringify({ fps: FPS, frames: total, shots: table, cues }, null, 1));
await post('/done', 'ok');
document.title = 'done';
