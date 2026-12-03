import Phaser from 'phaser';
import { LAYOUT } from '../../config';
import { COLORS, CSS, termText } from '../theme';
import { HUD_DEPTH } from './hudUtil';

export type ToastTone = 'good' | 'bad' | 'info';

interface QueuedToast {
  text: string;
  tone: ToastTone;
}

const TONE: Record<ToastTone, { border: number; css: string; tag: string }> = {
  good: { border: COLORS.good, css: CSS.good, tag: '[OK]' },
  bad: { border: COLORS.bad, css: CSS.bad, tag: '[!]' },
  info: { border: COLORS.accent, css: CSS.accent, tag: '[i]' },
};

const MAX_WIDTH = 760;
const MAX_QUEUE = 6;

/** Seconds a toast stays up: long enough to read it, so longer text gets more time. */
function showSeconds(text: string): number {
  return Phaser.Math.Clamp(1.6 + text.length * 0.035, 2.4, 5.5);
}

/** One toast at a time, sliding in at the top of the office area. */
export class Toasts {
  private readonly scene: Phaser.Scene;
  private queue: QueuedToast[] = [];
  private current: Phaser.GameObjects.Container | null = null;
  private currentText = '';
  private age = 0;
  private life = 2.4;
  private held = false;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  push(text: string, tone: ToastTone = 'info', urgent = false): void {
    if (!text) return;
    // Skip exact repeats (same message already showing or waiting).
    if (text === this.currentText && this.current && this.age < this.life - 0.6) return;
    if (this.queue.some((q) => q.text === text)) return;
    if (urgent) {
      this.queue.unshift({ text, tone });
      // Cut the current toast short so the urgent one shows right away.
      if (this.current) this.age = Math.max(this.age, this.life - 0.2);
    } else {
      this.queue.push({ text, tone });
      if (this.queue.length > MAX_QUEUE) this.queue.splice(0, this.queue.length - MAX_QUEUE);
    }
  }

  private showNext(): void {
    const next = this.queue.shift();
    if (!next) return;
    const tone = TONE[next.tone] ?? TONE.info;
    const tag = termText(this.scene, 0, 0, tone.tag, 22, tone.css);
    const text = termText(this.scene, 0, 0, next.text, 22, CSS.ink).setWordWrapWidth(MAX_WIDTH - 40 - tag.width, true);
    const w = Math.min(MAX_WIDTH, Math.ceil(tag.width + text.width) + 34);
    const h = Math.ceil(Math.max(tag.height, text.height)) + 10;
    const g = this.scene.add.graphics();
    g.fillStyle(0x000000, 0.4).fillRect(-w / 2 + 3, 3, w, h);
    g.fillStyle(tone.border, 1).fillRect(-w / 2, 0, w, h);
    g.fillStyle(COLORS.panel, 1).fillRect(-w / 2 + 2, 2, w - 4, h - 4);
    g.fillStyle(tone.border, 1).fillRect(-w / 2 + 2, 2, 4, h - 4);
    tag.setPosition(-w / 2 + 14, 4);
    text.setPosition(-w / 2 + 14 + tag.width + 8, 4);
    this.current = this.scene.add
      .container(LAYOUT.office.x + LAYOUT.office.w / 2, LAYOUT.office.y + 8, [g, tag, text])
      .setDepth(HUD_DEPTH.toasts);
    this.currentText = next.text;
    this.age = 0;
    // Hurry up a little when many toasts are waiting.
    this.life = showSeconds(next.text) * (this.queue.length >= 2 ? 0.7 : 1);
  }

  /**
   * `hold` freezes the toasts while something covers them (a minigame). The toast
   * that was up starts over afterwards, so nothing is shown where nobody can see it.
   */
  update(dt: number, hold = false): void {
    if (hold) {
      this.held = true;
      return;
    }
    if (this.held) {
      this.held = false;
      this.age = Math.min(this.age, 0.18);
    }
    if (!this.current) {
      this.showNext();
      if (!this.current) return;
    }
    this.age += dt;
    const c = this.current;
    const inT = Phaser.Math.Clamp(this.age / 0.18, 0, 1);
    const outT = Phaser.Math.Clamp((this.age - (this.life - 0.25)) / 0.25, 0, 1);
    const baseY = LAYOUT.office.y + 8;
    c.y = Math.round(baseY - 24 * (1 - Phaser.Math.Easing.Back.Out(inT)) - 16 * outT);
    c.setAlpha(Math.min(inT, 1 - outT));
    if (this.age >= this.life) {
      c.destroy();
      this.current = null;
      this.currentText = '';
      this.showNext();
    }
  }
}
