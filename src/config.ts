import type { DifficultyId, Level } from './core/types';

export const GAME_WIDTH = 960;
export const GAME_HEIGHT = 540;

/** Pixel font for titles, labels and HUD numbers. Looks best at 8, 16, 24 or 32 px. */
export const FONT_PIXEL = '"Press Start 2P", monospace';
/** Terminal font for body text, dialogue and code. Looks best at 16 to 32 px. */
export const FONT_TERM = '"VT323", monospace';

/** Screen regions every scene respects, so HUD, office and minigames never overlap. */
export const LAYOUT = {
  hudTop: { x: 0, y: 0, w: GAME_WIDTH, h: 52 },
  hudBottom: { x: 0, y: 508, w: GAME_WIDTH, h: 32 },
  /** Office play area between the two HUD bars. */
  office: { x: 0, y: 52, w: GAME_WIDTH, h: 456 },
  /** Minigame monitor panel, drawn centred over the office. */
  minigamePanel: { x: 100, y: 70, w: 760, h: 420 },
} as const;

/** All balance numbers live here so they can be tuned in one place. */
export const BALANCE = {
  /** A workday 08:00–16:00 lasts this many real seconds. */
  dayRealSeconds: 180,
  dayStartHour: 8,
  dayEndHour: 16,
  /** Progress bar is 0..1 and starts a third full. */
  progressStart: 1 / 3,
  /** Drain grows by this fraction per day after day 1. */
  drainGrowthPerDay: 0.1,
  /** Extra drain while hiding under the desk (multiplier). */
  hideDrainMultiplier: 1.75,
  progressGain: { 1: 0.14, 2: 0.18, 3: 0.24 } as Record<Level, number>,
  scoreGain: { 1: 100, 2: 200, 3: 350 } as Record<Level, number>,
  /** Score multiplier grows by this per day after day 1. */
  scoreGrowthPerDay: 0.25,
  dayBonusScore: 500,
  minigameSeconds: { 1: 10, 2: 15, 3: 20 } as Record<Level, number>,
  /** High IQ makes tasks slightly easier: more time. */
  highIqTimeMultiplier: 1.2,
  failCooldownSeconds: 5,
  /** Seconds before a helped person gets a new issue (random in range). */
  npcIssueCooldown: [15, 25] as [number, number],
  /** Chance that merge-conflict / code-review get the Thorvald twist, and find-bug becomes the space shooter. */
  twistChance: 0.2,
  /** Progress lost when Thorvald catches you using ChatGPT. */
  caughtPenalty: 0.05,
  /** Thorvald's conversations last this many times longer. */
  thorvaldTalkMultiplier: 2,
  /** Random events start on this day. */
  eventsFromDay: 2,
  firstEventAfterSeconds: 25,
  /** Seconds between events: max(min, base - perDay * day), plus up to 'jitter'. */
  eventInterval: { base: 55, perDay: 5, min: 22, jitter: 10 },
  /** "Dagens vri" (data/dayTwists.ts) starts on this day. Day 1 is plain, so the player can learn. */
  twistsFromDay: 2,
  /** Field-of-view multiplier of the watcher on a "watcher" day. Grows a little each day. */
  dayFovBoost: { from: 1.3, perDay: 0.1, max: 1.7 },
  /** The two consultants you did not pick: seconds before they can help, and between each time. */
  teammate: { firstAfterSeconds: 8, cooldownSeconds: 45 },
  /** Milliseconds the office stays on screen after the day is decided, so the result can be seen. */
  dayEndHoldMs: { won: 1600, lost: 1400 },
  booster: {
    coffeeSeconds: 12,
    coffeeSpeedMultiplier: 1.5,
    headphonesSeconds: 15,
    pizzaExtraMinutes: 60,
    /** Seconds between booster spawns, and how many can lie on the floor at once. */
    spawnEverySeconds: 20,
    maxOnFloor: 2,
  },
  events: {
    scopeChangeLoss: 0.08,
    buildBrokenSeconds: 10,
    customerVisitSeconds: 15,
    customerVisitFovMultiplier: 1.4,
  },
} as const;

export interface DifficultyDef {
  id: DifficultyId;
  name: string;
  /** Progress lost per real second on day 1. */
  drainPerSecond: number;
  /** Chance of level 1, 2 and 3 minigames on day 1. Shifts towards level 3 each day. */
  levelWeights: [number, number, number];
}

export const DIFFICULTIES: DifficultyDef[] = [
  { id: 'easy', name: 'Bare en liten endring', drainPerSecond: 0.0018, levelWeights: [0.6, 0.3, 0.1] },
  { id: 'normal', name: 'Siste runde, lover', drainPerSecond: 0.0026, levelWeights: [0.35, 0.4, 0.25] },
  { id: 'hard', name: 'Helt siste versjon', drainPerSecond: 0.0034, levelWeights: [0.15, 0.35, 0.5] },
];

export function difficultyById(id: DifficultyId): DifficultyDef {
  return DIFFICULTIES.find((d) => d.id === id) ?? DIFFICULTIES[0];
}
