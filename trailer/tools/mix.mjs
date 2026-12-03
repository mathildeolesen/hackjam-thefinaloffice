// Builds the trailer's soundtrack from the cue list the renderer wrote.
//   node mix.mjs <renderDir> <out.wav> [assetsDir]
// Three buses (voices, music, effects); the music ducks under the voices.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [renderDir, outFile, assets = 'trailer/assets'] = process.argv.slice(2);
const SR = 48000;
const timeline = JSON.parse(readFileSync(join(renderDir, 'timeline.json'), 'utf8'));
const seconds = timeline.frames / timeline.fps;
const N = Math.ceil(seconds * SR);

/** Decode any audio file to stereo float samples at 48 kHz. */
function decode(file) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', '2', '-ar', String(SR), '-'], { maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(`kan ikke lese ${file}: ${r.stderr}`);
  return new Float32Array(r.stdout.buffer, r.stdout.byteOffset, Math.floor(r.stdout.byteLength / 4));
}

/** Cut the silence before the first sound (recorded clips start a little late). */
function trimStart(s, threshold = 0.004) {
  let i = 0;
  while (i < s.length && Math.abs(s[i]) < threshold) i++;
  i -= i % 2;
  return s.subarray(Math.max(0, i - 2 * Math.floor(SR * 0.004)));
}

function peak(s) {
  let p = 0;
  for (let i = 0; i < s.length; i++) p = Math.max(p, Math.abs(s[i]));
  return p || 1;
}

const cache = new Map();
/** A clip, trimmed and scaled so its loudest sample is `level`. */
function clip(file, level, trim = false) {
  const key = `${file}|${level}|${trim}`;
  if (!cache.has(key)) {
    let s = decode(file);
    if (trim) s = trimStart(s);
    const g = level / peak(s);
    const out = new Float32Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s[i] * g;
    cache.set(key, out);
  }
  return cache.get(key);
}

/**
 * A voice line, scaled to the same loudness as the others. Shouted lines have
 * high peaks and little body, so matching peaks would leave them too quiet.
 */
function voiceClip(file, target = 0.17) {
  const key = `voice|${file}`;
  if (!cache.has(key)) {
    const s = decode(file);
    let sum = 0;
    let n = 0;
    for (let i = 0; i < s.length; i++) {
      if (Math.abs(s[i]) > 0.01) {
        sum += s[i] * s[i];
        n++;
      }
    }
    const g = target / Math.sqrt(sum / Math.max(1, n));
    const out = new Float32Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s[i] * g;
    cache.set(key, out);
  }
  return cache.get(key);
}
/** Lines that sit in the busiest part of the film get a little extra. */
const VOICE_GAIN = { vo_t4: 1.3, vo_t3: 1.1 };

const voice = new Float32Array(N * 2);
const music = new Float32Array(N * 2);
const effects = new Float32Array(N * 2);

/** Add `src` to `bus` at time t. `until` cuts it there with a short fade. */
function place(bus, src, t, gain = 1, until = Infinity) {
  const start = Math.round(t * SR) * 2;
  const end = Math.min(bus.length, start + src.length, Number.isFinite(until) ? Math.round(until * SR) * 2 : Infinity);
  const fade = Math.floor(SR * 0.05) * 2;
  for (let i = Math.max(0, start); i < end; i++) {
    let g = gain;
    if (end - i < fade && end < start + src.length) g *= (end - i) / fade;
    bus[i] += src[i - start] * g;
  }
}

const TRAILER_FX = { boom: 0.95, riser: 0.55, whoosh: 0.42, glitch: 0.5 };
const GAME_LEVEL = { success: 0.42, fail: 0.4, caught: 0.45, event: 0.42, pickup: 0.36, explode: 0.3, shoot: 0.16, blip: 0.2, select: 0.28, talk: 0.25, hide: 0.3, tick: 0.3, error: 0.32 };

const cues = [...timeline.cues].sort((a, b) => a.t - b.t);
const missing = new Set();
const counts = {};
for (let k = 0; k < cues.length; k++) {
  const c = cues[k];
  const gain = c.gain ?? 1;
  counts[c.clip] = (counts[c.clip] || 0) + 1;
  if (c.clip === 'music_stop') continue;
  if (c.clip.startsWith('vo_')) {
    const file = join(assets, 'vo', `${c.clip.slice(3)}.wav`);
    place(voice, voiceClip(file), c.t, gain * (VOICE_GAIN[c.clip] || 1));
  } else if (c.clip.startsWith('music_')) {
    const stop = cues.slice(k + 1).find((x) => x.clip === 'music_stop' || x.clip.startsWith('music_'));
    const file = join(assets, 'game', `${c.clip}.webm`);
    if (!existsSync(file)) {
      missing.add(c.clip);
      continue;
    }
    place(music, clip(file, c.clip === 'music_menu' ? 0.3 : 0.5, true), c.t, gain, stop ? stop.t : Infinity);
  } else if (c.clip.startsWith('game_')) {
    const file = join(assets, 'game', `${c.clip}.webm`);
    if (!existsSync(file)) {
      missing.add(c.clip);
      continue;
    }
    place(effects, clip(file, GAME_LEVEL[c.clip.slice(5)] ?? 0.3, true), c.t, gain);
  } else if (TRAILER_FX[c.clip]) {
    place(effects, clip(join(assets, 'sfx', `${c.clip}.mp3`), TRAILER_FX[c.clip]), c.t, gain);
  } else {
    missing.add(c.clip);
  }
}

// Duck the music (a lot) and the effects (a little) while someone is speaking.
const win = Math.floor(SR * 0.02);
let env = 0;
const up = 1 - Math.exp(-1 / (0.03 * SR));
const down = 1 - Math.exp(-1 / (0.35 * SR));
let acc = 0;
const mix = new Float32Array(N * 2);
let level = 0;
let limited = 0;
for (let i = 0; i < N; i++) {
  const v = Math.max(Math.abs(voice[i * 2]), Math.abs(voice[i * 2 + 1]));
  acc = Math.max(v, acc * (1 - 1 / win));
  const target = Math.min(1, acc / 0.25);
  env += (target - env) * (target > env ? up : down);
  const mg = 1 - 0.75 * env;
  const eg = 1 - 0.55 * env;
  for (let ch = 0; ch < 2; ch++) {
    // Headroom first, so the limiter only catches the odd peak instead of flattening the mix.
    const x = 0.72 * (voice[i * 2 + ch] + music[i * 2 + ch] * mg + effects[i * 2 + ch] * eg);
    // Soft limit: gentle above 0.8, never over 1.
    const a = Math.abs(x);
    if (a > 0.8) limited++;
    mix[i * 2 + ch] = a <= 0.8 ? x : Math.sign(x) * (0.8 + 0.2 * Math.tanh((a - 0.8) / 0.2));
    level = Math.max(level, Math.abs(mix[i * 2 + ch]));
  }
}

// 16-bit WAV.
const data = Buffer.alloc(mix.length * 2);
for (let i = 0; i < mix.length; i++) data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, mix[i])) * 32767), i * 2);
const head = Buffer.alloc(44);
head.write('RIFF', 0);
head.writeUInt32LE(36 + data.length, 4);
head.write('WAVEfmt ', 8);
head.writeUInt32LE(16, 16);
head.writeUInt16LE(1, 20);
head.writeUInt16LE(2, 22);
head.writeUInt32LE(SR, 24);
head.writeUInt32LE(SR * 4, 28);
head.writeUInt16LE(4, 32);
head.writeUInt16LE(16, 34);
head.write('data', 36);
head.writeUInt32LE(data.length, 40);
writeFileSync(outFile, Buffer.concat([head, data]));

console.log(`lydspor: ${seconds.toFixed(2)} s, topp ${level.toFixed(2)}, ${cues.length} lydhendelser, begrenset ${((100 * limited) / (N * 2)).toFixed(3)} % av samplene`);
console.log('per klipp: ' + Object.entries(counts).map(([k, v]) => `${k}×${v}`).join(' '));
if (missing.size) console.log('MANGLER: ' + [...missing].join(', '));
