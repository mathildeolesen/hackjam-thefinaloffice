import Phaser from 'phaser';
import { BALANCE } from '../config';
import { MINIGAMES } from '../data/minigames';
import { Audio } from '../audio/Audio';
import { state } from './GameState';
import type {
  CharacterId,
  DayEndedPayload,
  DifficultyId,
  Level,
  MinigameKey,
  MinigameLaunchData,
  MinigameResult,
} from './types';

/** Scene keys. */
export const SCENES = {
  boot: 'Boot',
  menu: 'Menu',
  intro: 'Intro',
  dayTransition: 'DayTransition',
  office: 'Office',
  hud: 'Hud',
  gameOver: 'GameOver',
} as const;

const MINIGAME_SCENE_KEYS = Object.values(MINIGAMES).map((m) => m.sceneKey);

export interface DayTransitionData {
  /** True when the previous day was won (show "versjonen er levert" before the new day). */
  afterWin: boolean;
}

let game: Phaser.Game | null = null;

/** Wire up day-end handling. Called once from main.ts. */
export function registerFlow(g: Phaser.Game): void {
  game = g;
  state.attach(g);
  state.on('day-ended', (p: DayEndedPayload) => {
    const mgr = g.scene;
    const day = state.day;
    // A minigame that was still open closes at once; the office and the HUD stay
    // up for a beat, so the player sees the bar fill (or run dry) and the HUD's
    // banner before the screen changes.
    stopIfRunning(mgr, MINIGAME_SCENE_KEYS);
    Audio.playMusic(p.won ? 'daywon' : 'gameover');
    window.setTimeout(
      () => {
        // The player left for the menu (or started over) in the meantime.
        if (state.day !== day) return;
        stopIfRunning(mgr, [...MINIGAME_SCENE_KEYS, SCENES.hud, SCENES.office]);
        if (p.won) {
          state.nextDay();
          mgr.start(SCENES.dayTransition, { afterWin: true } satisfies DayTransitionData);
        } else {
          state.finishRun(p.reason);
          mgr.start(SCENES.gameOver);
        }
      },
      p.won ? BALANCE.dayEndHoldMs.won : BALANCE.dayEndHoldMs.lost,
    );
  });
}

function stopIfRunning(mgr: Phaser.Scenes.SceneManager, keys: string[]): void {
  for (const key of keys) {
    const scene = mgr.getScene(key);
    if (!scene) continue;
    const s = scene.sys.settings.status;
    if (s >= Phaser.Scenes.PENDING && s <= Phaser.Scenes.SLEEPING) mgr.stop(key);
  }
}

/** Start a new run from the menu or the game-over screen. */
export function startNewRun(characterId: CharacterId, difficultyId: DifficultyId, opts: { skipIntro?: boolean } = {}): void {
  if (!game) return;
  state.startRun(characterId, difficultyId);
  const mgr = game.scene;
  stopIfRunning(mgr, [SCENES.menu, SCENES.gameOver, SCENES.intro]);
  if (opts.skipIntro) mgr.start(SCENES.dayTransition, { afterWin: false } satisfies DayTransitionData);
  else mgr.start(SCENES.intro);
}

/** Called by the intro scene when the onboarding is done. */
export function finishIntro(): void {
  if (!game) return;
  stopIfRunning(game.scene, [SCENES.intro]);
  game.scene.start(SCENES.dayTransition, { afterWin: false } satisfies DayTransitionData);
}

/** Called by the day-transition scene when the black screen is done: starts office + HUD. */
export function beginDay(): void {
  if (!game) return;
  state.startDay();
  const mgr = game.scene;
  stopIfRunning(mgr, [SCENES.dayTransition]);
  mgr.start(SCENES.office);
  mgr.start(SCENES.hud);
  Audio.playMusic('office');
}

/** Go back to the title screen (from game over or pause). */
export function goToMenu(): void {
  if (!game) return;
  const mgr = game.scene;
  state.day = null;
  stopIfRunning(mgr, [...MINIGAME_SCENE_KEYS, SCENES.hud, SCENES.office, SCENES.gameOver, SCENES.dayTransition, SCENES.intro]);
  mgr.start(SCENES.menu);
}

export interface MinigameRequest {
  key: MinigameKey;
  /** e.g. "Kari (Tech lead)". */
  giverLabel: string;
  /** First name and what the giver said about this issue (shown in the minigame header). */
  giverName?: string;
  issueLine?: string;
  issueNumber: number;
}

export interface MinigameOutcome {
  key: MinigameKey;
  level: Level;
  result: MinigameResult;
  progressDelta: number;
  /** True if the player may retry right away (Ctrl+Z was used); otherwise use BALANCE.failCooldownSeconds. */
  noCooldown: boolean;
}

/**
 * Launch a minigame over the office. Pauses the office scene (the day clock keeps
 * running), picks level, hint and twist, applies the result to the state and
 * resumes the office. Returns false if no minigame could start (e.g. the build is broken).
 */
export function launchMinigame(office: Phaser.Scene, req: MinigameRequest, onDone: (o: MinigameOutcome) => void): boolean {
  const d = state.day;
  if (!d || !d.running || d.inMinigame) return false;
  if (state.isBuildBroken()) {
    state.emit('toast', 'Bygget feiler. Ingen minispill kan startes akkurat nå.', 'bad');
    Audio.sfx('error');
    return false;
  }

  let key = req.key;
  let twist: MinigameLaunchData['twist'] = null;
  if (key === 'find-bug' && Math.random() < BALANCE.twistChance) key = 'space-shooter';
  if ((key === 'merge-conflict' || key === 'code-review') && Math.random() < BALANCE.twistChance) twist = 'thorvald';

  const level = state.pickLevel();
  const data: MinigameLaunchData = {
    key,
    level,
    hint: state.takeHintLevel(),
    timeLimit: state.minigameTimeLimit(level),
    twist,
    giverLabel: req.giverLabel,
    giverName: req.giverName,
    issueLine: req.issueLine,
    issueNumber: req.issueNumber,
    onComplete: (result) => {
      if (!state.day) return;
      state.day.inMinigame = false;
      const progressDelta = state.applyMinigameResult(level, result);
      const noCooldown = !result.success && state.consumeCtrlZ();
      if (state.day?.running) {
        office.scene.resume();
        onDone({ key, level, result, progressDelta, noCooldown });
      }
    },
  };

  d.inMinigame = true;
  state.endConversation();
  office.scene.pause();
  office.scene.launch(MINIGAMES[key].sceneKey, data);
  return true;
}
