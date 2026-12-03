import Phaser from 'phaser';
import { BALANCE, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { SCENES, beginDay, type DayTransitionData } from '../core/flow';
import { state, versionFilename } from '../core/GameState';
import { LORE, pickLine } from '../data/lore';
import { CSS, pixelText, termText } from '../ui/theme';

const WON_MS = 1600;
const DAY_MS = 2200;
const FADE_MS = 350;

type Phase = 'won' | 'day' | 'done';

/** Black screen between days (Five Nights at Freddy's style): "DAG N" and the new filename. */
export class DayTransitionScene extends Phaser.Scene {
  private phase: Phase = 'day';
  private dayIndex = 1;
  private layer: Phaser.GameObjects.Container | null = null;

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

    const kb = this.input.keyboard;
    kb?.on('keydown-ENTER', () => this.skip());
    kb?.on('keydown-SPACE', () => this.skip());
    this.input.on('pointerdown', () => this.skip());

    if (data?.afterWin && this.dayIndex > 1) this.showWon();
    else this.showDay();
  }

  private clearLayer(): void {
    this.time.removeAllEvents();
    if (this.layer) {
      this.tweens.killTweensOf(this.layer);
      this.layer.destroy(true);
    }
    this.layer = this.add.container(0, 0).setAlpha(0);
    this.tweens.add({ targets: this.layer, alpha: 1, duration: FADE_MS });
  }

  private showWon(): void {
    this.phase = 'won';
    this.clearLayer();
    const L = this.layer!;
    const cx = GAME_WIDTH / 2;
    const prev = versionFilename(this.dayIndex - 1);
    L.add(pixelText(this, cx, 190, 'VERSJONEN ER LEVERT', 24, CSS.good).setOrigin(0.5));
    L.add(termText(this, cx, 240, `${prev}.zip  [OK]`, 32, CSS.ink).setOrigin(0.5));
    L.add(
      termText(this, cx, 300, pickLine(LORE.dayWon, this.dayIndex - 2), 24, CSS.muted)
        .setOrigin(0.5, 0)
        .setAlign('center')
        .setWordWrapWidth(720),
    );
    this.time.delayedCall(WON_MS, () => this.fadeOutThen(() => this.showDay()));
  }

  private showDay(): void {
    this.phase = 'day';
    this.clearLayer();
    const L = this.layer!;
    const cx = GAME_WIDTH / 2;
    const day = this.dayIndex;
    const start = `${String(BALANCE.dayStartHour).padStart(2, '0')}:00`;
    L.add(pixelText(this, cx, 170, `DAG ${day}`, 32, CSS.ink).setOrigin(0.5));
    L.add(pixelText(this, cx, 212, start, 16, CSS.muted).setOrigin(0.5));

    // The filename types itself out, like a save dialog.
    const file = termText(this, cx, 262, '', 32, CSS.warn).setOrigin(0.5);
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

    L.add(
      termText(this, cx, 310, pickLine(LORE.dayIntros, day - 1), 24, CSS.muted)
        .setOrigin(0.5, 0)
        .setAlign('center')
        .setWordWrapWidth(720),
    );
    L.add(pixelText(this, GAME_WIDTH - 24, GAME_HEIGHT - 24, 'ENTER: HOPP OVER', 8, '#3a3d55').setOrigin(1, 1));
    this.time.delayedCall(DAY_MS, () => this.finish());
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
