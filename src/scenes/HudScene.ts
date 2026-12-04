import Phaser from 'phaser';
import { LAYOUT } from '../config';
import { SCENES, goToMenu } from '../core/flow';
import { state } from '../core/GameState';
import { MINIGAMES } from '../data/minigames';
import { LORE } from '../data/lore';
import { Audio } from '../audio/Audio';
import type { BoosterId, ConversationState, DayEndedPayload, Level, MinigameResult, RandomEventId } from '../core/types';
import { COLORS, CSS, pixelText, termText } from '../ui/theme';
import { TopBar } from '../ui/hud/TopBar';
import { BottomBar } from '../ui/hud/BottomBar';
import { ConversationBox } from '../ui/hud/ConversationBox';
import { Toasts, type ToastTone } from '../ui/hud/Toasts';
import { PauseOverlay } from '../ui/hud/PauseOverlay';
import { OfficeIndicators } from '../ui/hud/OfficeIndicators';
import { HUD_DEPTH } from '../ui/hud/hudUtil';
import type { OfficeScene } from './OfficeScene';

const MINIGAME_KEYS: string[] = Object.values(MINIGAMES).map((m) => m.sceneKey);
/** Minigames where the player types letters: P and M must reach the minigame there. */
const TYPING_MINIGAMES = new Set<string>([MINIGAMES['name-version'].sceneKey]);

const MUTE_LINES = ['Lyd av. Endelig fred til å kode.', 'Lyd av. Thorvald høres fortsatt i hodet ditt.'];
const UNMUTE_LINES = ['Lyd på. Velkommen tilbake til støyen.', 'Lyd på. Open office, full pakke.'];

/**
 * HUD on top of the office (below minigames) during a day: top bar, bottom bar,
 * conversation box, toasts, minigame result pop-ups and the pause screen.
 */
export class HudScene extends Phaser.Scene {
  private top!: TopBar;
  private bottom!: BottomBar;
  private conv!: ConversationBox;
  private toasts!: Toasts;
  private officeIndicators!: OfficeIndicators;
  private pauseOverlay!: PauseOverlay;
  private eventFlash!: Phaser.GameObjects.Graphics;
  private eventFlashT = 0;
  /** Scenes this HUD paused (and therefore the only ones it may resume). */
  private pausedByHud: string[] = [];
  private hudPaused = false;
  private stateHandlers: [string, (...args: never[]) => void][] = [];

  constructor() {
    super(SCENES.hud);
  }

  create(): void {
    this.pausedByHud = [];
    this.hudPaused = false;
    this.eventFlashT = 0;
    this.stateHandlers = [];

    this.top = new TopBar(this);
    this.bottom = new BottomBar(this);
    this.conv = new ConversationBox(this);
    this.toasts = new Toasts(this);
    this.officeIndicators = new OfficeIndicators(this);
    this.pauseOverlay = new PauseOverlay(this);
    this.eventFlash = this.add.graphics().setDepth(HUD_DEPTH.floats).setVisible(false);

    // ------------------------------------------------ state events
    this.listen('toast', (text: string, tone: ToastTone) => this.toasts.push(text, tone ?? 'info'));
    this.listen('random-event', (_id: RandomEventId) => {
      this.eventFlashT = 1;
      this.cameras.main.shake(180, 0.004);
    });
    this.listen('booster', (id: BoosterId) => this.bottom.pop(`booster:${id}`));
    this.listen('minigame-result', (_level: Level, result: MinigameResult, progressDelta: number, scoreDelta: number) =>
      this.showResult(result, progressDelta, scoreDelta),
    );
    this.listen('conversation-start', (_c: ConversationState) => this.conv.sync());
    this.listen('conversation-end', () => this.conv.sync());
    this.listen('day-ended', (p: DayEndedPayload) => this.showDayEnd(p));
    // The HUD is started right after the day, so 'day-started' has already fired.
    this.announceTwist();

    // ------------------------------------------------ keys
    const kb = this.input.keyboard;
    const onKey = (e: KeyboardEvent): void => this.onKey(e);
    kb?.on('keydown', onKey);
    const onBlur = (): void => {
      if (!this.hudPaused) this.setPause(true);
    };
    this.game.events.on(Phaser.Core.Events.BLUR, onBlur);
    // The office camera has rendered and followed the player before this scene renders.
    this.events.on(Phaser.Scenes.Events.PRE_RENDER, this.updateOfficeIndicators, this);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const [name, fn] of this.stateHandlers) state.off(name, fn);
      this.stateHandlers = [];
      kb?.off('keydown', onKey);
      this.game.events.off(Phaser.Core.Events.BLUR, onBlur);
      this.events.off(Phaser.Scenes.Events.PRE_RENDER, this.updateOfficeIndicators, this);
      if (this.hudPaused) {
        // Stopped while paused (e.g. Q to menu): never leave the global clock frozen.
        state.setPaused(false);
        this.hudPaused = false;
      }
      this.pausedByHud = [];
      // Put the HUD back right above the office (pause brought it to the top).
      this.scene.moveAbove(SCENES.office, SCENES.hud);
    });
  }

  private listen(name: string, fn: (...args: never[]) => void): void {
    state.on(name, fn);
    this.stateHandlers.push([name, fn]);
  }

  // ---------------------------------------------------------------- input

  private typingMinigameActive(): boolean {
    for (const key of TYPING_MINIGAMES) if (this.scene.isActive(key)) return true;
    return false;
  }

  private onKey(e: KeyboardEvent): void {
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (k === 'escape') {
      this.setPause(!this.hudPaused);
      return;
    }
    // Letters belong to the minigame while the player is typing a filename.
    if (!this.hudPaused && this.typingMinigameActive()) return;
    if (k === 'p') this.setPause(!this.hudPaused);
    else if (k === 'm') this.toggleMute();
    else if (k === 'q' && this.hudPaused) {
      Audio.sfx('select');
      this.setPause(false, false);
      goToMenu();
    }
  }

  private toggleMute(): void {
    const muted = Audio.toggleMute();
    const lines = muted ? MUTE_LINES : UNMUTE_LINES;
    this.toasts.push(lines[Math.floor(Math.random() * lines.length)], 'info', true);
    this.pauseOverlay.refresh();
  }

  /**
   * Pause or resume the day. Only scenes that were running when we paused are
   * paused, and only those are resumed (the office stays paused under a minigame).
   */
  private setPause(on: boolean, resumeScenes = true): void {
    if (on === this.hudPaused) return;
    if (on) {
      const d = state.day;
      if (!d || !d.running || state.paused) return;
      this.hudPaused = true;
      state.setPaused(true);
      this.pausedByHud = [];
      for (const key of [SCENES.office, ...MINIGAME_KEYS]) {
        if (this.scene.isActive(key)) {
          this.scene.pause(key);
          this.pausedByHud.push(key);
        }
      }
      // Draw the pause screen above a running minigame.
      this.scene.bringToTop();
      this.pauseOverlay.show();
      Audio.sfx('blip');
    } else {
      this.hudPaused = false;
      if (resumeScenes) {
        for (const key of this.pausedByHud) if (this.scene.isPaused(key)) this.scene.resume(key);
      }
      this.pausedByHud = [];
      state.setPaused(false);
      this.scene.moveAbove(SCENES.office, SCENES.hud);
      this.pauseOverlay.hide();
      if (resumeScenes) Audio.sfx('blip');
    }
  }

  // ---------------------------------------------------------------- effects

  private showResult(result: MinigameResult, progressDelta: number, scoreDelta: number): void {
    const { x, y } = TopBar.barCenter();
    let text: string;
    let color: string;
    if (result.success) {
      const pct = Math.round(progressDelta * 100);
      text = `+${pct}%  +${scoreDelta}`;
      color = CSS.good;
    } else if (progressDelta < 0) {
      text = `${Math.round(progressDelta * 100)}%`;
      color = CSS.bad;
    } else {
      text = result.reason === 'timeout' ? 'TIDEN UTE  +0%' : 'FEILET  +0%';
      color = CSS.bad;
    }
    const t = pixelText(this, x, y + 14, text, 16, color).setOrigin(0.5).setStroke('#000000', 4).setDepth(HUD_DEPTH.floats);
    t.setScale(0.6);
    this.tweens.add({ targets: t, scale: 1, duration: 160, ease: 'Back.Out' });
    this.tweens.add({
      targets: t,
      y: y - 4,
      alpha: 0,
      delay: 900,
      duration: 900,
      ease: 'Quad.In',
      onComplete: () => t.destroy(),
    });
  }

  /** Remind the player of dagens vri once the office is on screen. */
  private announceTwist(): void {
    const d = state.day;
    if (!d?.twist || d.elapsed > 1) return;
    const name = d.watcher ? LORE.people[d.watcher].name : 'Noen';
    this.toasts.push(`Dagens vri: ${d.twist.text.replace('{navn}', name)}`, 'info');
  }

  /**
   * The day is decided. The office stays on screen for a moment (see flow.ts);
   * this is the banner that says what happened while the bar fills or runs dry.
   */
  private showDayEnd(p: DayEndedPayload): void {
    const d = state.day;
    const o = LAYOUT.office;
    const cx = o.x + o.w / 2;
    const cy = o.y + o.h / 2;
    const title = p.won ? 'LEVERT!' : p.reason === 'time' ? `KLOKKA BLE ${state.endClockText()}` : 'BAREN ER TOM';
    const sub = p.won ? `${d?.filename ?? 'final'}.zip er hos kunden.` : `${d?.filename ?? 'final'}.zip ble aldri levert.`;
    const color = p.won ? COLORS.good : COLORS.bad;
    const css = p.won ? CSS.good : CSS.bad;

    // Starts a little below the top bar, so the "+18 %" pop-up under the bar stays bright.
    const dim = this.add.rectangle(o.x, o.y + 30, o.w, o.h - 30, 0x000000, 0).setOrigin(0).setDepth(HUD_DEPTH.pause);
    this.tweens.add({ targets: dim, fillAlpha: 0.5, duration: 250 });
    const band = this.add.graphics().setDepth(HUD_DEPTH.pause);
    band.fillStyle(color, 1).fillRect(o.x, cy - 52, o.w, 104);
    band.fillStyle(COLORS.bg, 1).fillRect(o.x, cy - 49, o.w, 98);
    const big = pixelText(this, cx, cy - 14, title, 32, css).setOrigin(0.5).setDepth(HUD_DEPTH.pause);
    const small = termText(this, cx, cy + 24, sub, 24, CSS.ink).setOrigin(0.5).setDepth(HUD_DEPTH.pause);
    big.setScale(1.5).setAlpha(0);
    this.tweens.add({ targets: big, scale: 1, alpha: 1, duration: 260, ease: 'Back.Out' });
    small.setAlpha(0);
    this.tweens.add({ targets: small, alpha: 1, delay: 180, duration: 200 });
    if (!p.won) this.cameras.main.shake(260, 0.006);
  }

  private drawEventFlash(dt: number): void {
    if (this.eventFlashT <= 0) {
      if (this.eventFlash.visible) this.eventFlash.setVisible(false);
      return;
    }
    this.eventFlashT = Math.max(0, this.eventFlashT - dt * 1.2);
    const o = LAYOUT.office;
    const a = this.eventFlashT * (0.6 + 0.4 * Math.sin(this.eventFlashT * 30));
    const g = this.eventFlash.setVisible(true);
    g.clear();
    g.lineStyle(6, COLORS.bad, a).strokeRect(o.x + 3, o.y + 3, o.w - 6, o.h - 6);
  }

  // ---------------------------------------------------------------- loop

  private updateOfficeIndicators(): void {
    const day = state.day;
    if (!day?.running || day.inMinigame || state.paused || !this.scene.isActive(SCENES.office)) {
      this.officeIndicators.update();
      return;
    }
    const office = this.scene.get(SCENES.office) as OfficeScene;
    this.officeIndicators.update(office.cameras.main.worldView, office.getNavigationTargets());
  }

  update(_time: number, deltaMs: number): void {
    if (!state.day) return;
    const dt = Math.min(deltaMs, 100) / 1000;
    this.top.update(dt);
    this.bottom.update(dt);
    this.conv.update(dt);
    // Minigames are drawn on top of the HUD, so toasts wait until the office is back.
    this.toasts.update(dt, state.day.inMinigame);
    this.pauseOverlay.update(dt);
    this.drawEventFlash(dt);
  }
}
