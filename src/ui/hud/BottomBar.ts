import Phaser from 'phaser';
import { LAYOUT } from '../../config';
import { state } from '../../core/GameState';
import { BOOSTERS } from '../../data/boosters';
import { RANDOM_EVENTS } from '../../data/events';
import type { BoosterId, RandomEventId } from '../../core/types';
import { COLORS, CSS, pixelText, termText } from '../theme';
import { HUD_DEPTH, mixColor } from './hudUtil';

const CONTROLS_FULL = 'WASD/piler: gå · E: ta issue · Space: gjem deg · N: si nei · P: pause · M: lyd · Z: zoom';
const CONTROLS_SHORT = 'WASD gå · E issue · Space gjem · N nei · P pause · M lyd · Z zoom';
const CONTROLS_TINY = 'P: pause · M: lyd';

interface ChipSpec {
  key: string;
  label: string;
  color: number;
  /** 0..1 remaining, or null for one-shot boosters. */
  frac: number | null;
  /** Seconds left, shown in the label. */
  seconds: number | null;
  isEvent: boolean;
}

interface Chip {
  key: string;
  x: number;
  w: number;
  text: Phaser.GameObjects.Text;
  baseLabel: string;
  color: number;
  isEvent: boolean;
  pop: number;
}

/** Bottom HUD bar: controls, active booster chips and random-event chips. */
export class BottomBar {
  private readonly scene: Phaser.Scene;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly controls: Phaser.GameObjects.Text;
  private chips: Chip[] = [];
  private signature = '';
  private time = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const { y, w, h } = LAYOUT.hudBottom;
    const bg = scene.add.graphics().setDepth(HUD_DEPTH.bars);
    bg.fillStyle(COLORS.panel, 1).fillRect(0, y, w, h);
    bg.fillStyle(COLORS.border, 1).fillRect(0, y, w, 2);
    this.g = scene.add.graphics().setDepth(HUD_DEPTH.bars);
    this.controls = termText(scene, 8, y + 7, CONTROLS_FULL, 18, CSS.muted).setDepth(HUD_DEPTH.bars);
  }

  /** Make the chip for this booster/event bounce (called on pickup). */
  pop(key: string): void {
    const c = this.chips.find((x) => x.key === key);
    if (c) c.pop = 1;
    else this.pendingPop = key;
  }

  private pendingPop: string | null = null;

  private collect(): ChipSpec[] {
    const d = state.day;
    if (!d) return [];
    const out: ChipSpec[] = [];
    for (const e of d.events) {
      out.push({
        key: `event:${e.id}`,
        label: RANDOM_EVENTS[e.id as RandomEventId].name.toUpperCase(),
        color: COLORS.bad,
        frac: e.total > 0 ? e.remaining / e.total : 0,
        seconds: Math.ceil(e.remaining),
        isEvent: true,
      });
    }
    for (const b of d.boosters) {
      out.push({
        key: `booster:${b.id}`,
        label: BOOSTERS[b.id as BoosterId].name.toUpperCase(),
        color: BOOSTERS[b.id as BoosterId].color,
        frac: b.total > 0 ? b.remaining / b.total : 0,
        seconds: Math.ceil(b.remaining),
        isEvent: false,
      });
    }
    if (d.rubberDuck) {
      out.push({ key: 'booster:rubberduck', label: 'GUMMIAND', color: BOOSTERS.rubberduck.color, frac: null, seconds: null, isEvent: false });
    }
    if (d.ctrlZ) {
      out.push({ key: 'booster:ctrlz', label: 'CTRL+Z', color: BOOSTERS.ctrlz.color, frac: null, seconds: null, isEvent: false });
    }
    return out;
  }

  private rebuild(specs: ChipSpec[]): void {
    for (const c of this.chips) c.text.destroy();
    const old = new Map(this.chips.map((c) => [c.key, c.pop]));
    this.chips = [];
    const y = LAYOUT.hudBottom.y;
    let right = LAYOUT.hudBottom.w - 6;
    // Rightmost chip is the first spec (events first: they matter most).
    for (const s of specs) {
      const text = pixelText(this.scene, 0, y + 9, s.label + (s.seconds !== null ? ' 99s' : ''), 8, CSS.ink).setDepth(HUD_DEPTH.bars + 1);
      const w = Math.ceil(text.width) + 18;
      const x = right - w;
      text.setX(x + 12);
      const isNew = !old.has(s.key);
      const pop = isNew && !this.signature ? 0 : isNew ? 1 : (old.get(s.key) ?? 0);
      this.chips.push({ key: s.key, x, w, text, baseLabel: s.label, color: s.color, isEvent: s.isEvent, pop });
      right = x - 6;
    }
    if (this.pendingPop) {
      const c = this.chips.find((x) => x.key === this.pendingPop);
      if (c) c.pop = 1;
      this.pendingPop = null;
    }
    // Fit the controls text into what is left.
    const room = right - 14;
    for (const t of [CONTROLS_FULL, CONTROLS_SHORT, CONTROLS_TINY]) {
      this.controls.setText(t);
      if (this.controls.width <= room) break;
    }
    this.controls.setVisible(this.controls.width <= room);
  }

  update(dt: number): void {
    this.time += dt;
    const specs = this.collect();
    const sig = specs.map((s) => s.key).join('|') || '-';
    if (sig !== this.signature) {
      this.rebuild(specs);
      this.signature = sig;
    }

    const g = this.g;
    g.clear();
    const y = LAYOUT.hudBottom.y + 5;
    const h = 24;
    for (let i = 0; i < this.chips.length; i++) {
      const c = this.chips[i];
      const s = specs[i];
      c.pop = Math.max(0, c.pop - dt * 3);
      const lift = Math.round(Math.sin(c.pop * Math.PI) * 4);
      const cy = y - lift;
      const blink = c.isEvent && Math.floor(this.time * 3) % 2 === 0;
      const border = c.isEvent ? (blink ? COLORS.bad : 0x8c2a2e) : c.color;
      g.fillStyle(border, 1).fillRect(c.x, cy, c.w, h);
      g.fillStyle(mixColor(COLORS.bg, c.color, c.isEvent ? 0.25 : 0.2), 1).fillRect(c.x + 2, cy + 2, c.w - 4, h - 4);
      // Colour swatch.
      g.fillStyle(c.color, 1).fillRect(c.x + 4, cy + 6, 5, 8);
      // Remaining time bar.
      if (s.frac !== null) {
        const bw = c.w - 8;
        g.fillStyle(COLORS.bg, 1).fillRect(c.x + 4, cy + h - 6, bw, 3);
        const low = s.frac < 0.3;
        const barCol = c.isEvent ? COLORS.warn : low && blink ? COLORS.bad : COLORS.ink;
        g.fillStyle(barCol, 1).fillRect(c.x + 4, cy + h - 6, Math.round(bw * Phaser.Math.Clamp(s.frac, 0, 1)), 3);
      } else {
        // One-shot: dotted "ready" line.
        g.fillStyle(c.color, 1);
        for (let dx = 4; dx < c.w - 6; dx += 4) g.fillRect(c.x + dx, cy + h - 6, 2, 2);
      }
      c.text.setY(cy + 4);
      c.text.setText(s.seconds !== null ? `${c.baseLabel} ${s.seconds}s` : c.baseLabel);
      c.text.setColor(c.isEvent ? CSS.bad : CSS.ink);
    }
  }
}
