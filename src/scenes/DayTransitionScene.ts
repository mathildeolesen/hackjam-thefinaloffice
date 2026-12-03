import Phaser from 'phaser';
import { BALANCE, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { SCENES, beginDay, type DayTransitionData } from '../core/flow';
import { state, versionFilename, type DayPlan } from '../core/GameState';
import { LORE, pickLine } from '../data/lore';
import { COLORS, CSS, pixelText, termText } from '../ui/theme';

const FADE_MS = 350;
/**
 * Skipping is ignored this long into each screen. Most minigames end on Enter or
 * Space, so without it one press too many would eat the whole screen.
 */
const SKIP_GUARD_MS = 600;

type Phase = 'won' | 'day' | 'done';

/** How long a screen with this much text stays up before it moves on by itself. */
function readMs(chars: number): number {
  return Phaser.Math.Clamp(1600 + chars * 50, 3000, 7500);
}

/** Black screen between days (Five Nights at Freddy's style): "DAG N", the new filename and dagens vri. */
export class DayTransitionScene extends Phaser.Scene {
  private phase: Phase = 'day';
  private dayIndex = 1;
  private layer: Phaser.GameObjects.Container | null = null;
  private skipReadyAt = 0;

  constructor() {
    super(SCENES.dayTransition);
  }

  create(data?: DayTransitionData): void {
    this.phase = 'day';
    this.layer = null;
    this.dayIndex = state.run?.day ?? 1;

    this.cameras.main.setBackgroundColor('#000000');
    this.cameras.main.resetFX();
    this.cameras.main.setAlpha(1);

    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
      // A key that is still held down from the minigame repeats: that is not a choice to skip.
      if (e.repeat) return;
      if (e.key === 'Enter' || e.key === ' ' || e.code === 'Space') this.skip();
    });
    this.input.on('pointerdown', () => this.skip());

    if (data?.afterWin && this.dayIndex > 1) this.showWon();
    else this.showDay();
  }

  private clearLayer(): Phaser.GameObjects.Container {
    this.time.removeAllEvents();
    // Also stops the blinking hint of the previous screen.
    this.tweens.killAll();
    this.layer?.destroy(true);
    const layer = this.add.container(0, 0).setAlpha(0);
    this.layer = layer;
    this.tweens.add({ targets: layer, alpha: 1, duration: FADE_MS });
    this.skipReadyAt = this.time.now + SKIP_GUARD_MS;

    // The skip hint appears once skipping actually works.
    const hint = pixelText(this, GAME_WIDTH - 24, GAME_HEIGHT - 24, 'ENTER: FORTSETT', 8, CSS.muted).setOrigin(1, 1).setAlpha(0);
    layer.add(hint);
    this.time.delayedCall(SKIP_GUARD_MS, () => {
      hint.setAlpha(1);
      this.tweens.add({ targets: hint, alpha: 0.35, duration: 520, yoyo: true, repeat: -1 });
    });
    return layer;
  }

  private showWon(): void {
    this.phase = 'won';
    const L = this.clearLayer();
    const cx = GAME_WIDTH / 2;
    const prev = versionFilename(this.dayIndex - 1);
    const line = pickLine(LORE.dayWon, this.dayIndex - 2);
    L.add(pixelText(this, cx, 190, 'VERSJONEN ER LEVERT', 24, CSS.good).setOrigin(0.5));
    L.add(termText(this, cx, 240, `${prev}.zip  [OK]`, 32, CSS.ink).setOrigin(0.5));
    L.add(termText(this, cx, 300, line, 24, CSS.muted).setOrigin(0.5, 0).setAlign('center').setWordWrapWidth(720));
    this.time.delayedCall(readMs(line.length + 30), () => this.fadeOutThen(() => this.showDay()));
  }

  private showDay(): void {
    this.phase = 'day';
    const L = this.clearLayer();
    const cx = GAME_WIDTH / 2;
    const day = this.dayIndex;
    const plan = state.run ? state.planDay() : null;
    const endHour = plan?.twist?.effects.endHour ?? BALANCE.dayEndHour;
    const hours = `${String(BALANCE.dayStartHour).padStart(2, '0')}:00 – ${String(endHour).padStart(2, '0')}:00`;
    const top = plan?.twist ? 104 : 150;

    L.add(pixelText(this, cx, top, `DAG ${day}`, 32, CSS.ink).setOrigin(0.5));
    L.add(pixelText(this, cx, top + 42, hours, 16, endHour === BALANCE.dayEndHour ? CSS.muted : CSS.bad).setOrigin(0.5));

    // The filename types itself out, like a save dialog.
    const file = termText(this, cx, top + 90, '', 32, CSS.warn).setOrigin(0.5);
    L.add(file);
    const full = `${versionFilename(day)}.zip`;
    let n = 0;
    this.time.addEvent({
      delay: 28,
      repeat: full.length - 1,
      callback: () => {
        n += 1;
        file.setText(full.slice(0, n));
      },
    });

    const intro = pickLine(LORE.dayIntros, day - 1);
    const introText = termText(this, cx, top + 124, intro, 24, CSS.muted).setOrigin(0.5, 0).setAlign('center').setWordWrapWidth(720);
    L.add(introText);

    let chars = intro.length + full.length;
    if (plan?.twist) chars += this.addTwist(L, plan, introText.y + introText.height + 26);
    this.time.delayedCall(readMs(chars), () => this.finish());
  }

  /** The framed "DAGENS VRI" box. Returns how many characters of text it added. */
  private addTwist(L: Phaser.GameObjects.Container, plan: DayPlan, y: number): number {
    const twist = plan.twist;
    if (!twist) return 0;
    const cx = GAME_WIDTH / 2;
    const w = 760;
    const watcher = plan.watcher ? LORE.people[plan.watcher] : null;
    const body = twist.text.replace('{navn}', watcher?.name ?? 'Noen');

    const frame = this.add.graphics();
    L.add(frame);
    const title = pixelText(this, cx, y + 16, `DAGENS VRI: ${twist.title.toUpperCase()}`, 16, CSS.warn).setOrigin(0.5, 0);
    const text = termText(this, cx, y + 44, body, 24, CSS.ink).setOrigin(0.5, 0).setAlign('center').setWordWrapWidth(w - 48);
    L.add([title, text]);
    let bottom = text.y + text.height;
    let chars = twist.title.length + body.length;

    // On a watcher day, say who the watcher is: the one-line portrait from the lore.
    if (watcher) {
      const who = termText(this, cx, bottom + 4, watcher.intro, 20, CSS.muted).setOrigin(0.5, 0).setAlign('center').setWordWrapWidth(w - 48);
      L.add(who);
      bottom = who.y + who.height;
      chars += watcher.intro.length;
    }

    const h = bottom + 14 - y;
    frame.fillStyle(COLORS.warn, 1).fillRect(cx - w / 2, y, w, h);
    frame.fillStyle(0x14110a, 1).fillRect(cx - w / 2 + 2, y + 2, w - 4, h - 4);
    return chars;
  }

  private fadeOutThen(next: () => void): void {
    const L = this.layer;
    if (!L) {
      next();
      return;
    }
    this.tweens.killTweensOf(L);
    this.tweens.add({ targets: L, alpha: 0, duration: FADE_MS, onComplete: next });
  }

  private skip(): void {
    if (this.time.now < this.skipReadyAt) return;
    if (this.phase === 'won') this.showDay();
    else if (this.phase === 'day') this.finish();
  }

  private finish(): void {
    if (this.phase === 'done') return;
    this.phase = 'done';
    this.time.removeAllEvents();
    this.cameras.main.fadeOut(FADE_MS, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => beginDay());
  }
}
