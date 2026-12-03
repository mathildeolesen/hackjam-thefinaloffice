import Phaser from 'phaser';
import { BALANCE, difficultyById, type DifficultyDef } from '../config';
import { CHARACTERS, TIER_STATS, type CharacterDef } from '../data/characters';
import { BOOSTERS } from '../data/boosters';
import { RANDOM_EVENTS, RANDOM_EVENT_IDS } from '../data/events';
import { DAY_TWISTS, type DayTwist, type DayTwistEffects } from '../data/dayTwists';
import { LORE, pickLine } from '../data/lore';
import { Audio } from '../audio/Audio';
import type {
  ActiveTimed,
  BoosterId,
  CharacterId,
  ConversationState,
  DayEndReason,
  DayEndedPayload,
  DifficultyId,
  HintLevel,
  Level,
  MinigameResult,
  NpcId,
  PersonId,
  RandomEventId,
  RunSummary,
} from './types';

const RECORD_KEY = 'the-final-office.record';
const NPC_IDS: NpcId[] = ['techlead', 'pm', 'customer', 'chatty', 'otherproject', 'hr'];

/** Filename of the version delivered on a given day: final, final_v2, final_v2_FINAL, ... */
export function versionFilename(dayIndex: number): string {
  if (dayIndex <= 1) return 'final';
  if (dayIndex === 2) return 'final_v2';
  if (dayIndex === 3) return 'final_v2_FINAL';
  if (dayIndex === 4) return 'final_v2_FINAL_ekte';
  return `final_v2_FINAL_ekte_${dayIndex - 3}`;
}

/** What is special about a day. Decided before the black screen, so the screen can announce it. */
export interface DayPlan {
  day: number;
  twist: DayTwist | null;
  /** The colleague who sees further today (only on a "watcher" day). */
  watcher: NpcId | null;
}

export interface RunState {
  characterId: CharacterId;
  difficultyId: DifficultyId;
  day: number;
  score: number;
  tasksDone: number;
  plan: DayPlan | null;
  /** Yesterday's twist, so the same one never comes two days in a row. */
  lastTwistId: string | null;
}

export interface DayState {
  index: number;
  filename: string;
  /** 0..1 */
  progress: number;
  /** Real seconds elapsed this day (only while not paused). */
  elapsed: number;
  /** Game-clock minute when the day ends (16:00 = 960, +60 per pizza). */
  endMinutes: number;
  running: boolean;
  ended: boolean;
  hiding: boolean;
  inMinigame: boolean;
  conversation: ConversationState | null;
  /** Timed boosters (coffee, headphones). */
  boosters: ActiveTimed<BoosterId>[];
  /** One-shot booster flags. */
  rubberDuck: boolean;
  ctrlZ: boolean;
  /** Active timed random events (build-broken, customer-visit). */
  events: ActiveTimed<RandomEventId>[];
  nextEventIn: number;
  /** Per-person field-of-view multiplier for the whole day (the watcher on a "watcher" day). */
  fovBoost: Partial<Record<PersonId, number>>;
  /** Dagens vri, or null on a plain day. */
  twist: DayTwist | null;
  watcher: NpcId | null;
}

/**
 * Event names emitted by `state` (Phaser EventEmitter):
 * - 'day-started' ()
 * - 'day-ended' (payload: DayEndedPayload)
 * - 'toast' (text: string, tone: 'good' | 'bad' | 'info')
 * - 'random-event' (id: RandomEventId)
 * - 'booster' (id: BoosterId)
 * - 'conversation-start' (c: ConversationState)
 * - 'conversation-end' ()
 * - 'minigame-result' (level: Level, result: MinigameResult, progressDelta: number, scoreDelta: number)
 * - 'progress' (delta: number)  // every manual change (not the constant drain)
 */
class GameStateImpl extends Phaser.Events.EventEmitter {
  run: RunState | null = null;
  day: DayState | null = null;
  paused = false;
  lastSummary: RunSummary | null = null;
  /** Minigame tutorials already shown this run (minigame keys, plus 'twist:thorvald'). */
  readonly tutorialsSeen = new Set<string>();
  /** Boosters picked up this run: the first pickup explains the effect, later ones are just flavour. */
  private readonly boostersSeen = new Set<BoosterId>();
  private attached = false;

  /** Hook the clock to the game loop. Called once from main.ts. */
  attach(game: Phaser.Game): void {
    if (this.attached) return;
    this.attached = true;
    game.events.on(Phaser.Core.Events.STEP, (_time: number, delta: number) => this.tick(delta));
  }

  get character(): CharacterDef {
    return CHARACTERS[this.run?.characterId ?? 'blazej'];
  }

  get difficulty(): DifficultyDef {
    return difficultyById(this.run?.difficultyId ?? 'easy');
  }

  get record(): number {
    try {
      return Number(localStorage.getItem(RECORD_KEY) ?? 0) || 0;
    } catch {
      return 0;
    }
  }

  // ---------------------------------------------------------------- run / day

  startRun(characterId: CharacterId, difficultyId: DifficultyId): void {
    this.run = { characterId, difficultyId, day: 1, score: 0, tasksDone: 0, plan: null, lastTwistId: null };
    this.day = null;
    this.paused = false;
    this.lastSummary = null;
    // Every new run explains each minigame again, so a new player on a shared machine gets the tutorial too.
    this.tutorialsSeen.clear();
    this.boostersSeen.clear();
  }

  /**
   * Decide what is special about the coming day. Safe to call more than once:
   * the black screen calls it to announce the twist, startDay() uses the same plan.
   */
  planDay(): DayPlan {
    const run = this.run;
    if (!run) throw new Error('planDay() before startRun()');
    if (run.plan && run.plan.day === run.day) return run.plan;
    let twist: DayTwist | null = null;
    if (run.day >= BALANCE.twistsFromDay && DAY_TWISTS.length > 0) {
      const fresh = DAY_TWISTS.filter((t) => t.id !== run.lastTwistId);
      const options = fresh.length > 0 ? fresh : DAY_TWISTS;
      twist = options[Math.floor(Math.random() * options.length)];
    }
    let watcher: NpcId | null = null;
    if (twist?.effects.watcher) {
      const present = NPC_IDS.filter((id) => !twist?.effects.absent?.includes(id));
      watcher = present[Math.floor(Math.random() * present.length)] ?? null;
    }
    if (twist) run.lastTwistId = twist.id;
    run.plan = { day: run.day, twist, watcher };
    return run.plan;
  }

  /** One number from today's twist, or the fallback on a plain day. */
  twistValue<K extends keyof DayTwistEffects>(key: K, fallback: NonNullable<DayTwistEffects[K]>): NonNullable<DayTwistEffects[K]> {
    return this.day?.twist?.effects[key] ?? fallback;
  }

  startDay(): void {
    if (!this.run) throw new Error('startDay() before startRun()');
    const index = this.run.day;
    const plan = this.planDay();
    const fovBoost: Partial<Record<PersonId, number>> = {};
    if (plan.watcher) {
      const b = BALANCE.dayFovBoost;
      fovBoost[plan.watcher] = Math.min(b.max, b.from + b.perDay * (index - 2));
    }
    this.day = {
      index,
      filename: versionFilename(index),
      progress: BALANCE.progressStart,
      elapsed: 0,
      endMinutes: (plan.twist?.effects.endHour ?? BALANCE.dayEndHour) * 60,
      running: true,
      ended: false,
      hiding: false,
      inMinigame: false,
      conversation: null,
      boosters: [],
      rubberDuck: false,
      ctrlZ: false,
      events: [],
      nextEventIn: BALANCE.firstEventAfterSeconds,
      fovBoost,
      twist: plan.twist,
      watcher: plan.watcher,
    };
    this.paused = false;
    this.emit('day-started');
  }

  /** Advance to the next day after a won day. */
  nextDay(): void {
    if (this.run) this.run.day += 1;
  }

  /** Close the run after a lost day; stores the record and the summary for the game-over screen. */
  finishRun(reason: DayEndReason): RunSummary {
    const run = this.run!;
    const oldRecord = this.record;
    const newRecord = run.score > oldRecord;
    if (newRecord) {
      try {
        localStorage.setItem(RECORD_KEY, String(run.score));
      } catch {
        /* ignore */
      }
    }
    this.lastSummary = {
      characterId: run.characterId,
      difficultyId: run.difficultyId,
      reason,
      dayReached: run.day,
      lastFilename: versionFilename(run.day),
      score: run.score,
      record: Math.max(oldRecord, run.score),
      newRecord,
      tasksDone: run.tasksDone,
    };
    return this.lastSummary;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  // ---------------------------------------------------------------- clock

  /** Current game-clock time in minutes since midnight (08:00 = 480). */
  minutes(): number {
    const d = this.day;
    if (!d) return BALANCE.dayStartHour * 60;
    const perSecond = ((BALANCE.dayEndHour - BALANCE.dayStartHour) * 60) / BALANCE.dayRealSeconds;
    return BALANCE.dayStartHour * 60 + d.elapsed * perSecond;
  }

  /** "HH:MM" of the game clock, in 5-minute steps. */
  clockText(): string {
    const m = Math.floor(this.minutes() / 5) * 5;
    const h = Math.floor(m / 60);
    const mm = m % 60;
    return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }

  /** "HH:MM" when the day ends (16:00, later with pizza). */
  endClockText(): string {
    const m = this.day?.endMinutes ?? BALANCE.dayEndHour * 60;
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  }

  /** 0 at the start of the day, 1 at the end. */
  dayFraction(): number {
    const d = this.day;
    if (!d) return 0;
    const start = BALANCE.dayStartHour * 60;
    return Phaser.Math.Clamp((this.minutes() - start) / (d.endMinutes - start), 0, 1);
  }

  drainPerSecond(): number {
    const d = this.day;
    if (!d || !this.run) return 0;
    const growth = 1 + BALANCE.drainGrowthPerDay * (this.run.day - 1);
    const twist = this.twistValue('drain', 1);
    return this.difficulty.drainPerSecond * growth * twist * (d.hiding ? BALANCE.hideDrainMultiplier : 1);
  }

  private tick(deltaMs: number): void {
    const d = this.day;
    if (!d || !d.running || this.paused) return;
    const dt = Math.min(deltaMs, 100) / 1000;
    d.elapsed += dt;

    d.boosters = d.boosters.filter((b) => (b.remaining -= dt) > 0);
    d.events = d.events.filter((e) => (e.remaining -= dt) > 0);

    // Events wait while a minigame covers the office, so the player always sees them land.
    if (this.run && this.run.day >= BALANCE.eventsFromDay && !d.inMinigame) {
      d.nextEventIn -= dt;
      if (d.nextEventIn <= 0) {
        this.triggerRandomEvent();
        d.nextEventIn = this.eventInterval();
      }
    }

    if (d.conversation) {
      d.conversation.remaining -= dt;
      if (d.conversation.remaining <= 0) this.endConversation();
    }

    this.changeProgress(-this.drainPerSecond() * dt, false);
    if (!d.running) return;

    // Rises from the first minute: linear with the clock, and fast when the bar is low.
    Audio.setIntensity(Math.max(this.dayFraction() * 1.15, 1 - d.progress * 1.6));

    if (this.minutes() >= d.endMinutes) this.endDay(false, 'time');
  }

  private endDay(won: boolean, reason: DayEndReason): void {
    const d = this.day;
    if (!d || d.ended) return;
    d.running = false;
    d.ended = true;
    d.conversation = null;
    if (won && this.run) this.run.score += BALANCE.dayBonusScore * this.run.day;
    const payload: DayEndedPayload = { won, reason };
    this.emit('day-ended', payload);
  }

  // ---------------------------------------------------------------- progress / score

  /** Change progress (positive or negative). Ends the day when it reaches 1 or 0. */
  addProgress(delta: number): void {
    this.changeProgress(delta, true);
  }

  private changeProgress(delta: number, notify: boolean): void {
    const d = this.day;
    if (!d || !d.running) return;
    d.progress = Phaser.Math.Clamp(d.progress + delta, 0, 1);
    if (notify) this.emit('progress', delta);
    if (d.progress >= 1) this.endDay(true, 'delivered');
    else if (d.progress <= 0) this.endDay(false, 'empty');
  }

  private scoreMultiplier(): number {
    return 1 + BALANCE.scoreGrowthPerDay * ((this.run?.day ?? 1) - 1);
  }

  /** Applies a finished minigame to progress and score. Returns the progress change. */
  applyMinigameResult(level: Level, result: MinigameResult): number {
    const run = this.run;
    if (!run || !this.day?.running) return 0;
    let progressDelta = 0;
    let scoreDelta = 0;
    if (result.success) {
      progressDelta = BALANCE.progressGain[level] * this.twistValue('gain', 1);
      scoreDelta = Math.round(BALANCE.scoreGain[level] * this.scoreMultiplier());
      run.score += scoreDelta;
      run.tasksDone += 1;
    } else if (result.reason === 'caught') {
      progressDelta = -BALANCE.caughtPenalty;
      this.emit('toast', `${LORE.thorvald.name}: ${pickLine(LORE.thorvald.caughtLines)}`, 'bad');
    }
    // Emit before changing progress, so listeners see the result even if it ends the day.
    this.emit('minigame-result', level, result, progressDelta, scoreDelta);
    if (progressDelta !== 0) this.addProgress(progressDelta);
    return progressDelta;
  }

  /** Weighted random level for the next minigame, shifted towards level 3 each day. */
  pickLevel(): Level {
    const [w1, w2, w3] = this.difficulty.levelWeights;
    const shift = Math.min(0.3, 0.05 * ((this.run?.day ?? 1) - 1));
    const a = Math.max(0.05, w1 - shift);
    const c = w3 + (w1 - a);
    const r = Math.random() * (a + w2 + c);
    if (r < a) return 1;
    if (r < a + w2) return 2;
    return 3;
  }

  /** Hint level for the next minigame. Consumes the rubber duck. */
  takeHintLevel(): HintLevel {
    const base = TIER_STATS.hint[this.character.iq];
    const d = this.day;
    if (d?.rubberDuck) {
      d.rubberDuck = false;
      return base === 'none' ? 'one' : 'all';
    }
    return base;
  }

  /** Seconds the next minigame of this level lasts (high IQ gets more time). */
  minigameTimeLimit(level: Level): number {
    const base = BALANCE.minigameSeconds[level];
    return this.character.iq === 'high' ? base * BALANCE.highIqTimeMultiplier : base;
  }

  /** True once if Ctrl+Z is held: the failed minigame may be retried without cooldown. */
  consumeCtrlZ(): boolean {
    const d = this.day;
    if (!d?.ctrlZ) return false;
    d.ctrlZ = false;
    return true;
  }

  // ---------------------------------------------------------------- boosters

  /**
   * Apply a booster. `quiet` skips the toast (used when a teammate hands it over
   * and says something themselves).
   */
  applyBooster(id: BoosterId, quiet = false): void {
    const d = this.day;
    if (!d || !d.running) return;
    const b = BALANCE.booster;
    switch (id) {
      case 'coffee':
        this.setTimed(d.boosters, 'coffee', b.coffeeSeconds);
        break;
      case 'headphones':
        this.setTimed(d.boosters, 'headphones', b.headphonesSeconds);
        if (d.conversation) this.endConversation();
        break;
      case 'rubberduck':
        d.rubberDuck = true;
        break;
      case 'ctrlz':
        d.ctrlZ = true;
        break;
      case 'pizza':
        d.endMinutes += b.pizzaExtraMinutes;
        break;
    }
    Audio.sfx('pickup');
    this.emit('booster', id);
    // The first pickup explains what it does; after that the player knows, so it is just flavour.
    const known = this.boostersSeen.has(id);
    this.boostersSeen.add(id);
    if (!quiet) this.emit('toast', `${BOOSTERS[id].name}: ${known ? LORE.boosters[id].flavor : BOOSTERS[id].effect}`, 'good');
  }

  hasBooster(id: BoosterId): boolean {
    const d = this.day;
    if (!d) return false;
    if (id === 'rubberduck') return d.rubberDuck;
    if (id === 'ctrlz') return d.ctrlZ;
    return d.boosters.some((b) => b.id === id);
  }

  /** Player walk speed in px/s, including coffee. */
  walkSpeed(): number {
    const base = TIER_STATS.walkSpeed[this.character.speed];
    return this.hasBooster('coffee') ? base * BALANCE.booster.coffeeSpeedMultiplier : base;
  }

  private setTimed<T extends string>(list: ActiveTimed<T>[], id: T, seconds: number): void {
    const existing = list.find((x) => x.id === id);
    if (existing) {
      existing.remaining = seconds;
      existing.total = seconds;
    } else list.push({ id, remaining: seconds, total: seconds });
  }

  // ---------------------------------------------------------------- random events

  private eventInterval(): number {
    const e = BALANCE.eventInterval;
    const day = this.run?.day ?? 1;
    return Math.max(e.min, e.base - e.perDay * day) + Math.random() * e.jitter;
  }

  private triggerRandomEvent(): void {
    const d = this.day;
    if (!d) return;
    const options = RANDOM_EVENT_IDS.filter((id) => !d.events.some((e) => e.id === id));
    if (options.length === 0) return;
    const id = options[Math.floor(Math.random() * options.length)];
    const ev = BALANCE.events;
    if (id === 'build-broken') this.setTimed(d.events, id, ev.buildBrokenSeconds);
    if (id === 'customer-visit') this.setTimed(d.events, id, ev.customerVisitSeconds);
    Audio.sfx('event');
    this.emit('random-event', id);
    this.emit('toast', `${RANDOM_EVENTS[id].name}! ${LORE.events[id].text}`, 'bad');
    if (id === 'scope-change') this.addProgress(-ev.scopeChangeLoss);
  }

  isEventActive(id: RandomEventId): boolean {
    return !!this.day?.events.some((e) => e.id === id);
  }

  isBuildBroken(): boolean {
    return this.isEventActive('build-broken');
  }

  // ---------------------------------------------------------------- field of view

  /** Radius in px of a person's field of view, given the player's boldness and active effects. */
  fovRadius(personId: PersonId): number {
    return TIER_STATS.fovRadius[this.character.boldness] * this.fovMultiplier(personId);
  }

  /** Total opening angle in degrees of a person's field of view. */
  fovAngleDeg(personId: PersonId): number {
    return Math.min(150, TIER_STATS.fovAngleDeg[this.character.boldness] * Math.sqrt(this.fovMultiplier(personId)));
  }

  fovMultiplier(personId: PersonId): number {
    const d = this.day;
    if (!d) return 1;
    let m = d.fovBoost[personId] ?? 1;
    if (this.isEventActive('customer-visit')) m *= BALANCE.events.customerVisitFovMultiplier;
    return m;
  }

  // ---------------------------------------------------------------- hiding / conversations

  setHiding(hiding: boolean): void {
    if (this.day) this.day.hiding = hiding;
  }

  /** True if nobody may start a conversation with the player right now. */
  isUntouchable(): boolean {
    const d = this.day;
    return !d || !d.running || d.hiding || d.inMinigame || !!d.conversation || this.hasBooster('headphones');
  }

  /**
   * Start a conversation that holds the player. Duration follows the player's boldness
   * (Thorvald talks twice as long). Returns false if the player cannot be interrupted now.
   */
  startConversation(personId: PersonId, name: string, line: string): boolean {
    const d = this.day;
    if (!d || this.isUntouchable()) return false;
    let seconds = TIER_STATS.conversationSeconds[this.character.boldness];
    if (personId === 'thorvald') seconds *= BALANCE.thorvaldTalkMultiplier;
    d.conversation = { personId, name, line, remaining: seconds, total: seconds, sayNo: null };
    Audio.sfx('talk');
    this.emit('conversation-start', d.conversation);
    return true;
  }

  /** The player says no. Respected → the conversation ends; overruled → it goes on (+1 s). */
  sayNo(): 'respected' | 'overruled' | 'none' {
    const c = this.day?.conversation;
    if (!c || c.sayNo) return 'none';
    const respected = Math.random() < TIER_STATS.sayNoChance[this.character.boldness];
    if (respected) {
      c.sayNo = 'respected';
      c.line = pickLine(LORE.sayNo.respected);
      c.remaining = Math.min(c.remaining, 0.6);
    } else {
      c.sayNo = 'overruled';
      c.line = pickLine(LORE.sayNo.overruled);
      c.remaining += 1;
      c.total += 1;
    }
    return c.sayNo;
  }

  endConversation(): void {
    const d = this.day;
    if (!d?.conversation) return;
    d.conversation = null;
    this.emit('conversation-end');
  }
}

export const state = new GameStateImpl();
