// 8-bit chiptune music and sound effects, synthesized live with the Web Audio API.
// No audio files: pulse waves (PeriodicWave with 12.5/25/50% duty), a triangle
// bass and a white-noise channel for drums. Each music track runs a lookahead
// scheduler (setInterval ~25 ms, scheduling ~120 ms ahead). The exported API is
// a contract used by the rest of the game; keep names and types unchanged.

export type MusicTrack = 'menu' | 'intro' | 'office' | 'daywon' | 'gameover';

export type Sfx =
  | 'blip' // menu cursor move, typing a key
  | 'select' // confirm in menus
  | 'success' // minigame solved
  | 'fail' // minigame failed
  | 'pickup' // booster picked up
  | 'caught' // seen by someone / caught by Thorvald
  | 'talk' // dialogue line appears
  | 'event' // random event starts
  | 'hide' // crawl under desk
  | 'shoot' // space shooter
  | 'explode' // space shooter hit
  | 'tick' // clock tick near the deadline
  | 'error'; // wrong answer inside a minigame

// ---------------------------------------------------------------------------
// Constants

const STORAGE_KEY = 'the-final-office.muted';
const MASTER_VOL = 0.8;
const MUSIC_VOL = 0.3;
const SFX_VOL = 0.55;
const LOOKAHEAD_S = 0.12;
const TICK_MS = 25;

// ---------------------------------------------------------------------------
// Note notation
//
// A channel is a string of space-separated tokens, one per 16th-note step:
//   "C5", "F#4", "Bb3"  start a note
//   "-"                  hold the previous note one more step
//   "."                  rest
// Drum channel tokens: k = kick, s = snare, h = closed hat, o = open hat, c = crash, "." = rest.

interface NoteEv {
  midi: number;
  len: number; // in steps
}

type DrumHit = 'k' | 's' | 'h' | 'o' | 'c';

const NOTE_BASE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function noteToMidi(tok: string): number | null {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(tok);
  if (!m) return null;
  const acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  return 12 * (Number(m[3]) + 1) + NOTE_BASE[m[1]] + acc;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function tokens(src: string): string[] {
  const t = src.trim();
  return t ? t.split(/\s+/) : [];
}

function parseNotes(src: string): (NoteEv | null)[] {
  const toks = tokens(src);
  const out: (NoteEv | null)[] = new Array(toks.length).fill(null);
  let last: NoteEv | null = null;
  toks.forEach((tok, i) => {
    if (tok === '-') {
      if (last) last.len++;
      return;
    }
    if (tok === '.') {
      last = null;
      return;
    }
    const midi = noteToMidi(tok);
    if (midi === null) {
      last = null;
      return;
    }
    last = { midi, len: 1 };
    out[i] = last;
  });
  return out;
}

function parseDrums(src: string): (DrumHit | null)[] {
  return tokens(src).map((t) => (t === 'k' || t === 's' || t === 'h' || t === 'o' || t === 'c' ? t : null));
}

// Small authoring helpers ---------------------------------------------------

/** One bar of 8th-note octave-bounce bass: root low, root high, staccato. */
function bounce(note: string, oct: number): string {
  const lo = `${note}${oct}`;
  const hi = `${note}${oct + 1}`;
  return `${lo} . ${hi} . `.repeat(4);
}

/** One bar of steady 8th-note bass on a single pitch. */
function pulse8(n: string): string {
  return `${n} . `.repeat(4 * 2);
}

/** One bar of two half-note pad notes. */
function pad(a: string, b: string): string {
  return `${a} - - - - - - - ${b} - - - - - - - `;
}

// ---------------------------------------------------------------------------
// Track definitions (all original melodies)

interface TrackDef {
  bpm: number;
  loop: boolean;
  lead: string;
  harm?: string;
  bass?: string;
  drums?: string;
  leadDuty: number;
  harmDuty: number;
  leadVol: number;
  harmVol: number;
  bassVol: number;
  drumVol: number;
  /** Chord tones per bar (note names), used for intensity arpeggios. */
  chords?: string[][];
  /** Whether setIntensity affects this track. */
  dynamic?: boolean;
}

const TRACK_DEFS: Record<MusicTrack, TrackDef> = {
  // Upbeat title loop in C major. "Deploy to prod on a Friday" energy.
  menu: {
    bpm: 140,
    loop: true,
    leadDuty: 0.25,
    harmDuty: 0.125,
    leadVol: 0.2,
    harmVol: 0.08,
    bassVol: 0.32,
    drumVol: 1,
    lead: [
      'E5 - G5 - C6 - G5 - A5 - G5 - E5 - D5 -',
      'E5 - - - C5 - E5 - A5 - - - G5 - E5 -',
      'F5 - A5 - C6 - A5 - G5 - F5 - E5 - F5 -',
      'G5 - - - - - D5 - G5 - B5 - D6 - - -',
      'E5 - G5 - C6 - G5 - A5 - G5 - E5 - G5 -',
      'A5 - - - G5 - E5 - C5 - D5 - E5 - - -',
      'F5 - E5 - D5 - C5 - A4 - C5 - F5 - A5 -',
      'G5 - F5 - D5 - B4 - C5 - - - - - . .',
    ].join(' '),
    harm: [
      pad('G4', 'E4'),
      pad('E4', 'C4'),
      pad('A4', 'F4'),
      pad('B4', 'D5'),
      pad('G4', 'E4'),
      pad('E4', 'C4'),
      pad('A4', 'F4'),
      pad('B4', 'E4'),
    ].join(' '),
    bass: [
      bounce('C', 2),
      bounce('A', 2),
      bounce('F', 2),
      bounce('G', 2),
      bounce('C', 2),
      bounce('A', 2),
      bounce('F', 2),
      'G2 . G3 . G2 . G3 . C3 . C3 . C2 . . .',
    ].join(' '),
    drums: [
      'k . h . s . h . k . k . s . h h',
      'k . h . s . h . k . k . s . h h',
      'k . h . s . h . k . k . s . h h',
      'k . h . s . h . k . k . s . o .',
      'k . h . s . h . k . k . s . h h',
      'k . h . s . h . k . k . s . h h',
      'k . h . s . h . k . k . s . h h',
      'k . h . s . h . s s . s s s s s',
    ].join(' '),
  },

  // Slower, ominous boss theme in A minor (Thorvald walks in with "one small thing").
  intro: {
    bpm: 92,
    loop: true,
    leadDuty: 0.5,
    harmDuty: 0.125,
    leadVol: 0.17,
    harmVol: 0.07,
    bassVol: 0.36,
    drumVol: 1,
    lead: [
      'A4 - - - - - - - E5 - - - - - D5 -',
      'C5 - - - B4 - - - Bb4 - - - - - - -',
      'D5 - - - F5 - - - A5 - - - G#5 - - -',
      'A5 - G#5 - F5 - E5 - - - - - - - . .',
      'A4 - C5 - E5 - A5 - - - G5 - F5 - E5 -',
      'F5 - - - E5 - D5 - C5 - - - D5 - - -',
      'D5 - E5 - F5 - G#5 - B5 - - - - - - -',
      'A5 - - - - - - - - - - - . . . .',
    ].join(' '),
    harm: [
      pad('E4', 'E4'),
      pad('E4', 'F4'),
      pad('F4', 'D4'),
      pad('E4', 'G#4'),
      pad('E4', 'C4'),
      pad('A4', 'F4'),
      pad('A4', 'G#4'),
      pad('E4', 'A3'),
    ].join(' '),
    bass: [
      pulse8('A2'),
      'A2 . A2 . A2 . A2 . A2 . A2 . Bb2 . Bb2 .',
      pulse8('D2'),
      pulse8('E2'),
      pulse8('A2'),
      pulse8('F2'),
      'D2 . D2 . D2 . D2 . E2 . E2 . E2 . E2 .',
      'A2 - - - . . . . A1 - - - . . . .',
    ].join(' '),
    drums: [
      'k . . . . . . . s . . . . . k .',
      'k . . . . . . . s . . . . . k .',
      'k . . . . . . . s . . . . . k .',
      'k . . . . . . . s . . . k . k .',
      'k . . . . . . . s . . . . . k .',
      'k . . . . . . . s . . . . . k .',
      'k . . . . . . . s . . . k . k .',
      'k . . . k . . . k . k . k k k k',
    ].join(' '),
  },

  // Looping work theme in D minor. Tempo/extra layers follow setIntensity.
  office: {
    bpm: 145,
    loop: true,
    dynamic: true,
    leadDuty: 0.25,
    harmDuty: 0.125,
    leadVol: 0.18,
    harmVol: 0.07,
    bassVol: 0.34,
    drumVol: 1,
    lead: [
      'D5 . D5 F5 - A5 - . G5 - F5 - E5 - D5 -',
      'F5 - - - D5 - Bb4 - . . D5 - F5 - G5 -',
      'E5 . E5 G5 - C6 - . Bb5 - A5 - G5 - E5 -',
      'A5 - - - E5 - C5 - E5 - . . A4 - . .',
      'D5 . D5 F5 - A5 - . D6 - C6 - A5 - F5 -',
      'G5 - F5 - D5 - F5 - . . Bb5 - A5 - G5 -',
      'G5 - Bb5 - D6 - - - C6 - Bb5 - A5 - G5 -',
      'A5 - - - C#6 - - - E6 - - - . . . .',
    ].join(' '),
    harm: [
      pad('A4', 'F4'),
      pad('F4', 'D4'),
      pad('G4', 'E4'),
      pad('E4', 'C4'),
      pad('A4', 'F4'),
      pad('F4', 'D4'),
      pad('D4', 'Bb4'),
      pad('C#5', 'E4'),
    ].join(' '),
    bass: [
      bounce('D', 2),
      bounce('Bb', 1),
      bounce('C', 2),
      bounce('A', 1),
      bounce('D', 2),
      bounce('Bb', 1),
      bounce('G', 1),
      bounce('A', 1),
    ].join(' '),
    drums: [
      'k . h . s . h . k k h . s . h .',
      'k . h . s . h . k k h . s . h .',
      'k . h . s . h . k k h . s . h .',
      'k . h . s . h . k k h . s . o .',
      'k . h . s . h . k k h . s . h .',
      'k . h . s . h . k k h . s . h .',
      'k . h . s . h . k k h . s . h .',
      'k . h . s . h . s . s s s s s s',
    ].join(' '),
    chords: [
      ['D', 'F', 'A'],
      ['Bb', 'D', 'F'],
      ['C', 'E', 'G'],
      ['A', 'C', 'E'],
      ['D', 'F', 'A'],
      ['Bb', 'D', 'F'],
      ['G', 'Bb', 'D'],
      ['A', 'C#', 'E'],
    ],
  },

  // ~3 s victory fanfare. "final_v2_FINAL er levert!"
  daywon: {
    bpm: 150,
    loop: false,
    leadDuty: 0.25,
    harmDuty: 0.5,
    leadVol: 0.22,
    harmVol: 0.1,
    bassVol: 0.36,
    drumVol: 1,
    lead: 'G4 . C5 . E5 . G5 . C6 - - . A5 . B5 . C6 - - - - - - - - - - - . .',
    harm: 'E4 . E4 . G4 . B4 . E5 - - . F5 . F5 . E5 - - - - - - - - - - - . .',
    bass: 'C3 . . . . . . . F3 - - . G3 . G3 . C3 - - - - - - - - - - - . .',
    drums: 'k . . . k . . . s . . . k . s . c . . . . . . . . . . . . .',
  },

  // Sad descending jingle, then silence. The build failed. Again.
  gameover: {
    bpm: 80,
    loop: false,
    leadDuty: 0.5,
    harmDuty: 0.125,
    leadVol: 0.2,
    harmVol: 0.06,
    bassVol: 0.34,
    drumVol: 1,
    lead: 'E5 - - . D5 - - . C5 - - . B4 - - . A4 - - - G#4 - - - A4 - - - - - - - . . . .',
    harm: 'C5 - - . B4 - - . A4 - - . G#4 - - . F4 - - - E4 - - - C4 - - - - - - - . . . .',
    bass: 'A3 - - . G3 - - . F3 - - . E3 - - . D3 - - - E3 - - - A2 - - - - - - - . . . .',
  },
};

interface CompiledTrack {
  def: TrackDef;
  steps: number;
  lead: (NoteEv | null)[];
  harm: (NoteEv | null)[];
  bass: (NoteEv | null)[];
  drums: (DrumHit | null)[];
  chords: number[][]; // midi pitch classes (octave 4) per bar
}

const compiled: Partial<Record<MusicTrack, CompiledTrack>> = {};

function compile(name: MusicTrack): CompiledTrack {
  const cached = compiled[name];
  if (cached) return cached;
  const def = TRACK_DEFS[name];
  const lead = parseNotes(def.lead);
  const harm = parseNotes(def.harm ?? '');
  const bass = parseNotes(def.bass ?? '');
  const drums = parseDrums(def.drums ?? '');
  const steps = Math.max(lead.length, harm.length, bass.length, drums.length, 1);
  const chords = (def.chords ?? []).map((bar) =>
    bar.map((n) => noteToMidi(`${n}4`)).filter((m): m is number => m !== null),
  );
  const c: CompiledTrack = { def, steps, lead, harm, bass, drums, chords };
  compiled[name] = c;
  return c;
}

// ---------------------------------------------------------------------------
// Audio graph

let ctx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let musicGain: GainNode | null = null;
let sfxGain: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
const waves = new Map<number, PeriodicWave>();

let initialized = false;
let unlocked = false;
let muted = loadMuted();

let currentTrack: MusicTrack | null = null;
let player: Player | null = null;

let targetIntensity = 0;
let smoothIntensity = 0;

const lastSfxAt: Partial<Record<Sfx, number>> = {};

function loadMuted(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveMuted(): void {
  try {
    localStorage.setItem(STORAGE_KEY, muted ? '1' : '0');
  } catch {
    /* storage unavailable */
  }
}

function hasUserActivation(): boolean {
  try {
    const ua = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
    return !!ua && ua.isActive;
  } catch {
    return false;
  }
}

/** Returns the context, creating it if allowed. Creation is deferred until a user gesture. */
function getCtx(force = false): AudioContext | null {
  if (ctx) return ctx;
  if (!force && !unlocked && !hasUserActivation()) return null;
  try {
    const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
    const Ctor = w.AudioContext ?? w.webkitAudioContext;
    if (!Ctor) return null;
    const c = new Ctor();
    masterGain = c.createGain();
    masterGain.gain.value = muted ? 0 : MASTER_VOL;
    masterGain.connect(c.destination);
    musicGain = c.createGain();
    musicGain.gain.value = MUSIC_VOL;
    musicGain.connect(masterGain);
    sfxGain = c.createGain();
    sfxGain.gain.value = SFX_VOL;
    sfxGain.connect(masterGain);

    const len = Math.floor(c.sampleRate);
    noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    c.onstatechange = () => onCtxState();
    ctx = c;
    return c;
  } catch {
    ctx = null;
    return null;
  }
}

function running(): AudioContext | null {
  return ctx && ctx.state === 'running' ? ctx : null;
}

function onCtxState(): void {
  try {
    if (!ctx || ctx.state !== 'running') return;
    unlocked = true;
    if (currentTrack && !player) startPlayer(currentTrack);
  } catch {
    /* never throw */
  }
}

function resumeCtx(): void {
  try {
    const c = getCtx(true);
    if (!c) return;
    if (c.state === 'running') {
      onCtxState();
      return;
    }
    const p = c.resume();
    if (p && typeof p.then === 'function') p.then(onCtxState, () => undefined);
  } catch {
    /* never throw */
  }
}

function onGesture(): void {
  resumeCtx();
}

function onVisibility(): void {
  try {
    if (!ctx) return;
    if (document.hidden) {
      if (ctx.state === 'running') void ctx.suspend().catch(() => undefined);
    } else if (unlocked && ctx.state !== 'running') {
      void ctx.resume().catch(() => undefined);
    }
  } catch {
    /* never throw */
  }
}

function pulseWave(c: AudioContext, duty: number): PeriodicWave {
  const key = Math.round(duty * 1000);
  const cached = waves.get(key);
  if (cached) return cached;
  const n = 48;
  const real = new Float32Array(n);
  const imag = new Float32Array(n);
  for (let k = 1; k < n; k++) {
    real[k] = Math.sin(2 * Math.PI * k * duty) / (Math.PI * k);
    imag[k] = (1 - Math.cos(2 * Math.PI * k * duty)) / (Math.PI * k);
  }
  const w = c.createPeriodicWave(real, imag);
  waves.set(key, w);
  return w;
}

// ---------------------------------------------------------------------------
// Voices

interface ToneOpts {
  slideTo?: number; // end frequency
  vibrato?: boolean;
  decay?: boolean; // percussive exponential decay instead of sustain
}

function tone(
  c: AudioContext,
  dest: AudioNode,
  wave: OscillatorType | number, // number = pulse duty
  freq: number,
  t: number,
  dur: number,
  vol: number,
  opts: ToneOpts = {},
): void {
  const d = Math.max(0.025, dur);
  const o = c.createOscillator();
  if (typeof wave === 'number') o.setPeriodicWave(pulseWave(c, wave));
  else o.type = wave;
  o.frequency.setValueAtTime(freq, t);
  if (opts.slideTo !== undefined) o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slideTo), t + d);

  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.004);
  if (opts.decay) {
    g.gain.exponentialRampToValueAtTime(Math.max(0.0005, vol * 0.02), t + d);
    g.gain.linearRampToValueAtTime(0, t + d + 0.01);
  } else {
    g.gain.linearRampToValueAtTime(vol * 0.75, Math.max(t + 0.005, t + d - 0.012));
    g.gain.linearRampToValueAtTime(0, t + d);
  }
  o.connect(g);
  g.connect(dest);

  let lfo: OscillatorNode | null = null;
  let lfoGain: GainNode | null = null;
  if (opts.vibrato && d > 0.3) {
    lfo = c.createOscillator();
    lfo.frequency.value = 5.5;
    lfoGain = c.createGain();
    lfoGain.gain.setValueAtTime(0, t);
    lfoGain.gain.linearRampToValueAtTime(freq * 0.012, t + Math.min(0.25, d * 0.5));
    lfo.connect(lfoGain);
    lfoGain.connect(o.frequency);
    lfo.start(t);
    lfo.stop(t + d + 0.03);
  }

  o.start(t);
  o.stop(t + d + 0.03);
  o.onended = () => {
    try {
      o.disconnect();
      g.disconnect();
      lfo?.disconnect();
      lfoGain?.disconnect();
    } catch {
      /* ignore */
    }
  };
}

function noise(
  c: AudioContext,
  dest: AudioNode,
  t: number,
  dur: number,
  vol: number,
  filter: BiquadFilterType,
  freq: number,
  freqEnd?: number,
): void {
  if (!noiseBuf) return;
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  const f = c.createBiquadFilter();
  f.type = filter;
  f.frequency.setValueAtTime(freq, t);
  if (freqEnd !== undefined) f.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.002);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0005, vol * 0.01), t + dur);
  g.gain.linearRampToValueAtTime(0, t + dur + 0.01);
  src.connect(f);
  f.connect(g);
  g.connect(dest);
  const offset = Math.random() * Math.max(0, noiseBuf.duration - dur - 0.05);
  src.start(t, offset);
  src.stop(t + dur + 0.03);
  src.onended = () => {
    try {
      src.disconnect();
      f.disconnect();
      g.disconnect();
    } catch {
      /* ignore */
    }
  };
}

function drum(c: AudioContext, dest: AudioNode, hit: DrumHit, t: number, vol: number): void {
  switch (hit) {
    case 'k':
      tone(c, dest, 'triangle', 170, t, 0.13, 0.75 * vol, { slideTo: 42, decay: true });
      noise(c, dest, t, 0.02, 0.12 * vol, 'lowpass', 2000);
      break;
    case 's':
      noise(c, dest, t, 0.13, 0.32 * vol, 'highpass', 1500);
      tone(c, dest, 'triangle', 240, t, 0.06, 0.3 * vol, { slideTo: 130, decay: true });
      break;
    case 'h':
      noise(c, dest, t, 0.035, 0.14 * vol, 'highpass', 7500);
      break;
    case 'o':
      noise(c, dest, t, 0.16, 0.13 * vol, 'highpass', 6500);
      break;
    case 'c':
      noise(c, dest, t, 0.9, 0.22 * vol, 'highpass', 3500);
      break;
  }
}

// ---------------------------------------------------------------------------
// Music player (one per playing track)

class Player {
  readonly track: CompiledTrack;
  readonly out: GainNode;
  private timer: ReturnType<typeof setInterval> | null = null;
  private step = 0;
  private nextTime = 0;
  private lastBass: number | null = null;
  private stopped = false;

  constructor(
    readonly name: MusicTrack,
    private readonly c: AudioContext,
    dest: AudioNode,
  ) {
    this.track = compile(name);
    this.out = c.createGain();
    const now = c.currentTime;
    this.out.gain.setValueAtTime(0, now);
    this.out.gain.linearRampToValueAtTime(1, now + 0.03);
    this.out.connect(dest);
    this.nextTime = now + 0.06;
    if (this.track.def.dynamic) smoothIntensity = targetIntensity;
    this.timer = setInterval(() => this.tick(), TICK_MS);
    this.tick();
  }

  private stepDur(): number {
    const def = this.track.def;
    const bpm = def.dynamic ? def.bpm + (210 - def.bpm) * smoothIntensity : def.bpm;
    return 60 / bpm / 4;
  }

  private tick(): void {
    if (this.stopped) return;
    try {
      const now = this.c.currentTime;
      // After a stall (background tab, suspended context) skip ahead instead of bursting notes.
      if (this.nextTime < now - 0.1) this.nextTime = now + 0.03;
      let guard = 0;
      while (this.nextTime < now + LOOKAHEAD_S && guard++ < 32) {
        if (this.track.def.dynamic) smoothIntensity += (targetIntensity - smoothIntensity) * 0.06;
        const dur = this.stepDur();
        this.playStep(this.step, this.nextTime, dur);
        this.nextTime += dur;
        this.step++;
        if (this.step >= this.track.steps) {
          if (this.track.def.loop) {
            this.step = 0;
          } else {
            this.finish();
            return;
          }
        }
      }
    } catch {
      this.stop();
    }
  }

  private playStep(i: number, t: number, sd: number): void {
    const { def, lead, harm, bass, drums, chords } = this.track;
    const c = this.c;
    const out = this.out;
    const intensity = def.dynamic ? smoothIntensity : 0;

    const l = lead[i];
    if (l) {
      tone(c, out, def.leadDuty, midiToFreq(l.midi), t, l.len * sd * 0.92, def.leadVol, { vibrato: l.len >= 4 });
    }
    const h = harm[i];
    if (h) tone(c, out, def.harmDuty, midiToFreq(h.midi), t, h.len * sd * 0.95, def.harmVol);

    const b = bass[i];
    if (b) {
      this.lastBass = b.midi;
      tone(c, out, 'triangle', midiToFreq(b.midi), t, Math.max(sd * 0.85, b.len * sd * 0.85), def.bassVol);
    } else if (intensity > 0.85 && this.lastBass !== null && i % 2 === 1) {
      // Driving 16th bass when the deadline is close.
      tone(c, out, 'triangle', midiToFreq(this.lastBass), t, sd * 0.7, def.bassVol * 0.7);
    }

    const d = drums[i] ?? null;
    if (d) drum(c, out, d, t, def.drumVol);
    else if (intensity > 0.4 && i % 2 === 0) drum(c, out, 'h', t, 0.35 + 0.5 * intensity);
    else if (intensity > 0.75 && i % 2 === 1) drum(c, out, 'h', t, 0.3);

    if (intensity > 0.6 && chords.length) {
      const chord = chords[Math.floor(i / 16) % chords.length];
      if (chord && chord.length) {
        const n = chord[i % chord.length] + (Math.floor(i / 4) % 2 === 0 ? 12 : 24);
        tone(c, out, 0.125, midiToFreq(n), t, sd * 0.8, 0.05 * Math.min(1, (intensity - 0.6) * 3 + 0.3));
      }
    }

    // Deadline clock: a ticking click on every beat at very high intensity.
    if (intensity > 0.88 && i % 4 === 0) {
      tone(c, out, 'square', 2400, t, 0.02, 0.035, { decay: true });
    }
  }

  private finish(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.stopped = true;
    const endAt = this.nextTime + 0.4;
    const delayMs = Math.max(0, (endAt - this.c.currentTime) * 1000) + 100;
    setTimeout(() => {
      try {
        this.out.disconnect();
      } catch {
        /* ignore */
      }
    }, delayMs);
    if (player === this) {
      player = null;
      if (currentTrack === this.name) currentTrack = null;
    }
  }

  stop(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    if (this.stopped) return;
    this.stopped = true;
    try {
      const now = this.c.currentTime;
      this.out.gain.cancelScheduledValues(now);
      this.out.gain.setValueAtTime(this.out.gain.value, now);
      this.out.gain.linearRampToValueAtTime(0, now + 0.06);
    } catch {
      /* ignore */
    }
    // Notes already scheduled (up to the lookahead) play into the faded gain.
    setTimeout(() => {
      try {
        this.out.disconnect();
      } catch {
        /* ignore */
      }
    }, (LOOKAHEAD_S + 0.4) * 1000);
  }
}

function startPlayer(track: MusicTrack): void {
  stopPlayer();
  const c = running();
  if (!c || !musicGain) return;
  try {
    player = new Player(track, c, musicGain);
  } catch {
    player = null;
  }
}

function stopPlayer(): void {
  const p = player;
  player = null;
  if (p) {
    try {
      p.stop();
    } catch {
      /* ignore */
    }
  }
}

// ---------------------------------------------------------------------------
// Sound effects

type SfxFn = (c: AudioContext, d: AudioNode, t: number) => void;

const n = (name: string): number => midiToFreq(noteToMidi(name) ?? 69);

const SFX: Record<Sfx, SfxFn> = {
  blip: (c, d, t) => {
    tone(c, d, 0.25, 1046, t, 0.035, 0.16, { decay: true });
  },
  select: (c, d, t) => {
    tone(c, d, 0.25, n('A5'), t, 0.05, 0.2);
    tone(c, d, 0.25, n('E6'), t + 0.05, 0.08, 0.2, { decay: true });
  },
  success: (c, d, t) => {
    const notes = ['C5', 'E5', 'G5', 'C6'];
    notes.forEach((x, i) => tone(c, d, 0.25, n(x), t + i * 0.06, 0.06, 0.2));
    tone(c, d, 0.5, n('E6'), t + 0.24, 0.22, 0.17, { decay: true });
    tone(c, d, 'triangle', n('C4'), t + 0.24, 0.22, 0.3, { decay: true });
  },
  fail: (c, d, t) => {
    tone(c, d, 0.5, n('G4'), t, 0.12, 0.2);
    tone(c, d, 0.5, n('Eb4'), t + 0.13, 0.12, 0.2);
    tone(c, d, 0.5, n('C4'), t + 0.26, 0.35, 0.2, { slideTo: n('C4') * 0.8 });
    tone(c, d, 'triangle', n('C3'), t + 0.26, 0.35, 0.3, { slideTo: n('C3') * 0.8 });
  },
  pickup: (c, d, t) => {
    tone(c, d, 0.125, 600, t, 0.1, 0.17, { slideTo: 1500 });
    tone(c, d, 0.25, n('A6'), t + 0.1, 0.12, 0.15, { decay: true });
  },
  caught: (c, d, t) => {
    for (let i = 0; i < 3; i++) {
      tone(c, d, 0.5, 880, t + i * 0.14, 0.07, 0.17);
      tone(c, d, 0.5, 622, t + i * 0.14 + 0.07, 0.07, 0.17);
    }
    noise(c, d, t, 0.15, 0.25, 'lowpass', 1200);
    tone(c, d, 'triangle', 110, t, 0.4, 0.35, { slideTo: 70 });
  },
  talk: (c, d, t) => {
    const pitches = [523, 587, 659, 698];
    tone(c, d, 0.125, pitches[Math.floor(Math.random() * pitches.length)], t, 0.035, 0.1, { decay: true });
  },
  event: (c, d, t) => {
    // Chat-notification "plingeling": somebody needs you, right now.
    tone(c, d, 0.25, n('G5'), t, 0.07, 0.17);
    tone(c, d, 0.25, n('C6'), t + 0.08, 0.07, 0.17);
    tone(c, d, 'triangle', n('E6'), t + 0.16, 0.25, 0.28, { decay: true });
    tone(c, d, 0.125, n('E6'), t + 0.16, 0.2, 0.08, { decay: true });
  },
  hide: (c, d, t) => {
    tone(c, d, 'triangle', 520, t, 0.18, 0.3, { slideTo: 140 });
    noise(c, d, t, 0.16, 0.1, 'bandpass', 2500, 600);
  },
  shoot: (c, d, t) => {
    tone(c, d, 0.25, 1300, t, 0.09, 0.13, { slideTo: 220 });
  },
  explode: (c, d, t) => {
    noise(c, d, t, 0.45, 0.4, 'lowpass', 3000, 120);
    tone(c, d, 0.5, 160, t, 0.3, 0.14, { slideTo: 40, decay: true });
  },
  tick: (c, d, t) => {
    tone(c, d, 'square', 2200, t, 0.018, 0.08, { decay: true });
    noise(c, d, t, 0.015, 0.08, 'highpass', 5000);
  },
  error: (c, d, t) => {
    tone(c, d, 0.5, 147, t, 0.08, 0.17);
    tone(c, d, 0.5, 139, t + 0.11, 0.14, 0.17);
  },
};

// ---------------------------------------------------------------------------
// Public API

export const Audio = {
  /** Call once; safe to call again. Unlocks the AudioContext on the first user gesture. */
  init(): void {
    if (initialized) return;
    try {
      if (typeof window === 'undefined') return;
      initialized = true;
      const opts: AddEventListenerOptions = { capture: true, passive: true };
      for (const ev of ['pointerdown', 'pointerup', 'keydown', 'touchend', 'mousedown']) {
        window.addEventListener(ev, onGesture, opts);
      }
      if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);
    } catch {
      /* never throw */
    }
  },

  playMusic(track: MusicTrack): void {
    try {
      Audio.init();
      if (!(track in TRACK_DEFS)) return;
      if (track === currentTrack) return;
      currentTrack = track;
      stopPlayer();
      getCtx();
      if (running()) startPlayer(track);
      // Otherwise the remembered track starts when the context unlocks (onCtxState).
    } catch {
      /* never throw */
    }
  },

  stopMusic(): void {
    try {
      currentTrack = null;
      stopPlayer();
    } catch {
      /* never throw */
    }
  },

  /** 0 = calm, 1 = panic (late in the day or bar almost empty). Changes tempo/intensity of the office track. */
  setIntensity(value: number): void {
    // Called every frame: only store a clamped target; the scheduler smooths it.
    if (!(value > 0)) targetIntensity = 0;
    else targetIntensity = value > 1 ? 1 : value;
  },

  sfx(name: Sfx): void {
    try {
      if (muted) return;
      const fn = SFX[name];
      if (!fn) return;
      getCtx();
      const c = running();
      if (!c || !sfxGain) {
        // Inside a gesture but still suspended: try to resume for next time.
        if (ctx && hasUserActivation()) resumeCtx();
        return;
      }
      const now = c.currentTime;
      const last = lastSfxAt[name];
      if (last !== undefined && now - last < 0.025) return; // avoid stacking the same sound
      lastSfxAt[name] = now;
      fn(c, sfxGain, now + 0.005);
    } catch {
      /* never throw */
    }
  },

  /** Toggles mute and returns the new muted state. */
  toggleMute(): boolean {
    muted = !muted;
    saveMuted();
    try {
      if (ctx && masterGain) {
        const now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(masterGain.gain.value, now);
        masterGain.gain.linearRampToValueAtTime(muted ? 0 : MASTER_VOL, now + 0.04);
      }
    } catch {
      /* never throw */
    }
    return muted;
  },

  isMuted(): boolean {
    return muted;
  },
};
