import Phaser from 'phaser';
import { LAYOUT } from '../../config';
import { state } from '../../core/GameState';
import { CHARACTERS } from '../../data/characters';
import { Audio } from '../../audio/Audio';
import { COLORS, CSS, pixelText } from '../theme';
import { HUD_DEPTH, progressColor } from './hudUtil';

const BAR = { x: 196, y: 20, w: 440, h: 26 };
const PORTRAIT = { x: 6, y: 6, size: 40 };

/**
 * Top HUD bar: player portrait + name + day, the big "final version" progress bar,
 * the clock with end time, and score / record.
 */
export class TopBar {
  private readonly scene: Phaser.Scene;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly fileLabel: Phaser.GameObjects.Text;
  private readonly statusLabel: Phaser.GameObjects.Text;
  private readonly pctLabel: Phaser.GameObjects.Text;
  private readonly dayLabel: Phaser.GameObjects.Text;
  private readonly clock: Phaser.GameObjects.Text;
  private readonly endLabel: Phaser.GameObjects.Text;
  private readonly scoreLabel: Phaser.GameObjects.Text;
  private readonly recordLabel: Phaser.GameObjects.Text;

  /** Progress value shown by the trailing "ghost" segment. */
  private ghost = -1;
  private flash = 0;
  private shownScore = -1;
  private lastEndMinutes = -1;
  private endFlash = 0;
  private lastTickBucket = -1;
  private time = 0;
  private lastFilename = '';

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const { w, h } = LAYOUT.hudTop;
    const bg = scene.add.graphics().setDepth(HUD_DEPTH.bars);
    bg.fillStyle(COLORS.bg, 1).fillRect(0, 0, w, h);
    bg.fillStyle(COLORS.panel, 1).fillRect(0, 0, w, h - 2);
    bg.fillStyle(COLORS.border, 1).fillRect(0, h - 2, w, 2);
    // Separators between sections.
    bg.fillStyle(COLORS.panelLight, 1);
    for (const sx of [184, 650, 806]) bg.fillRect(sx, 6, 2, h - 14);

    // Portrait.
    bg.fillStyle(COLORS.border, 1).fillRect(PORTRAIT.x - 2, PORTRAIT.y - 2, PORTRAIT.size + 4, PORTRAIT.size + 4);
    bg.fillStyle(COLORS.bg, 1).fillRect(PORTRAIT.x, PORTRAIT.y, PORTRAIT.size, PORTRAIT.size);
    this.addPortrait();

    const ch = CHARACTERS[state.run?.characterId ?? 'blazej'];
    pixelText(scene, 54, 9, ch.name.toUpperCase(), 8, CSS.ink).setDepth(HUD_DEPTH.bars);
    this.dayLabel = pixelText(scene, 54, 24, '', 16, CSS.warn).setDepth(HUD_DEPTH.bars);

    this.g = scene.add.graphics().setDepth(HUD_DEPTH.bars);
    this.fileLabel = pixelText(scene, BAR.x, 6, '', 8, CSS.ink).setDepth(HUD_DEPTH.bars);
    this.statusLabel = pixelText(scene, BAR.x + BAR.w, 6, '', 8, CSS.muted).setOrigin(1, 0).setDepth(HUD_DEPTH.bars);
    this.pctLabel = pixelText(scene, BAR.x + BAR.w / 2, BAR.y + BAR.h / 2 + 1, '', 16, CSS.ink)
      .setOrigin(0.5)
      .setStroke('#000000', 4)
      .setDepth(HUD_DEPTH.bars);

    this.clock = pixelText(scene, 728, 6, '', 24, CSS.ink).setOrigin(0.5, 0).setDepth(HUD_DEPTH.bars);
    this.endLabel = pixelText(scene, 728, 34, '', 8, CSS.muted).setOrigin(0.5, 0).setDepth(HUD_DEPTH.bars);

    this.scoreLabel = pixelText(scene, 950, 10, '', 8, CSS.ink).setOrigin(1, 0).setDepth(HUD_DEPTH.bars);
    this.recordLabel = pixelText(scene, 950, 28, '', 8, CSS.muted).setOrigin(1, 0).setDepth(HUD_DEPTH.bars);
  }

  private addPortrait(): void {
    const key = CHARACTERS[state.run?.characterId ?? 'blazej'].portraitKey;
    if (!this.scene.textures.exists(key)) return;
    const img = this.scene.add.image(0, 0, key).setOrigin(0).setDepth(HUD_DEPTH.bars);
    // Crop a square from the top centre so the face fills the frame without stretching.
    const fw = img.width;
    const fh = img.height;
    const side = Math.min(fw, fh);
    const cx = Math.floor((fw - side) / 2);
    const cy = fh > fw ? Math.floor((fh - side) * 0.15) : 0;
    const s = PORTRAIT.size / side;
    img.setCrop(cx, cy, side, side).setScale(s);
    img.setPosition(PORTRAIT.x - cx * s, PORTRAIT.y - cy * s);
  }

  /** Bar position, for effects that should start from the bar. */
  static barCenter(): { x: number; y: number } {
    return { x: BAR.x + BAR.w / 2, y: BAR.y + BAR.h };
  }

  update(dt: number): void {
    this.time += dt;
    const d = state.day;
    const run = state.run;
    if (!d) return;

    // ------------------------------------------------ progress bar
    const p = d.progress;
    if (this.ghost < 0 || d.filename !== this.lastFilename) this.ghost = p;
    this.lastFilename = d.filename;
    if (p > this.ghost + 0.002) this.flash = 1;
    // The ghost follows the real value: quickly upwards, slowly downwards (shows the loss).
    this.ghost += (p - this.ghost) * Math.min(1, dt * (p > this.ghost ? 8 : 2.5));
    this.flash = Math.max(0, this.flash - dt * 3);

    const critical = p < 0.2;
    const pulse = critical ? 0.5 + 0.5 * Math.sin(this.time * 10) : 0;
    const g = this.g;
    g.clear();
    // Frame (red and pulsing when critical).
    const frame = critical ? (pulse > 0.5 ? COLORS.bad : 0x7a1f24) : COLORS.border;
    g.fillStyle(frame, 1).fillRect(BAR.x - 3, BAR.y - 3, BAR.w + 6, BAR.h + 6);
    g.fillStyle(COLORS.bg, 1).fillRect(BAR.x - 1, BAR.y - 1, BAR.w + 2, BAR.h + 2);

    const real = Math.round(BAR.w * p);
    const ghostW = Math.round(BAR.w * Phaser.Math.Clamp(this.ghost, 0, 1));
    let col = progressColor(p);
    if (critical) col = pulse > 0.5 ? COLORS.bad : 0xb8343a;
    if (this.flash > 0) {
      const c = Phaser.Display.Color.Interpolate.ColorWithColor(
        Phaser.Display.Color.IntegerToColor(col),
        Phaser.Display.Color.IntegerToColor(0xffffff),
        100,
        Math.round(this.flash * 60),
      );
      col = Phaser.Display.Color.GetColor(c.r, c.g, c.b);
    }
    if (ghostW > real) g.fillStyle(0xffffff, 0.55).fillRect(BAR.x, BAR.y, ghostW, BAR.h);
    if (real > 0) {
      g.fillStyle(col, 1).fillRect(BAR.x, BAR.y, real, BAR.h);
      // Pixel shading: highlight on top, shadow at the bottom.
      g.fillStyle(0xffffff, 0.25).fillRect(BAR.x, BAR.y, real, 3);
      g.fillStyle(0x000000, 0.25).fillRect(BAR.x, BAR.y + BAR.h - 4, real, 4);
    }
    // Segments: the zip is packed in chunks.
    g.fillStyle(COLORS.bg, 0.55);
    for (let sx = BAR.x + 22; sx < BAR.x + BAR.w; sx += 22) g.fillRect(sx, BAR.y, 2, BAR.h);
    // Marker for the start level (a third full).
    g.fillStyle(COLORS.muted, 0.6).fillRect(BAR.x + Math.round(BAR.w / 3), BAR.y + BAR.h, 2, 3);

    const pct = Math.round(p * 100);
    this.pctLabel.setText(`${pct}%`);
    this.fileLabel.setText(`${d.filename}.zip`);
    this.fileLabel.setColor(critical ? (pulse > 0.5 ? CSS.bad : CSS.ink) : CSS.ink);
    if (d.ended) this.statusLabel.setText(p >= 1 ? 'LEVERT!' : 'DRITTJOBB').setColor(p >= 1 ? CSS.good : CSS.bad);
    else if (critical) this.statusLabel.setText('KORRUPT?!').setColor(CSS.bad);
    else if (d.hiding) this.statusLabel.setText('GJEMMER DEG').setColor(CSS.warn);
    else if (p >= 0.85) this.statusLabel.setText('NESTEN FINAL').setColor(CSS.good);
    else this.statusLabel.setText('PAKKER ...').setColor(CSS.muted);

    // ------------------------------------------------ day
    this.dayLabel.setText(`DAG ${d.index}`);

    // ------------------------------------------------ clock
    const minutes = state.minutes();
    const left = d.endMinutes - minutes;
    this.clock.setText(state.clockText());
    if (left <= 30) this.clock.setColor(Math.floor(this.time * 4) % 2 === 0 ? CSS.bad : CSS.ink);
    else if (left <= 60) this.clock.setColor(CSS.warn);
    else this.clock.setColor(CSS.ink);

    if (this.lastEndMinutes >= 0 && d.endMinutes > this.lastEndMinutes) this.endFlash = 2;
    this.lastEndMinutes = d.endMinutes;
    this.endFlash = Math.max(0, this.endFlash - dt);
    this.endLabel.setText(`FRIST ${state.endClockText()}`);
    this.endLabel.setColor(this.endFlash > 0 && Math.floor(this.endFlash * 6) % 2 === 0 ? CSS.good : CSS.muted);

    // Tick every 5 game minutes in the last 30 minutes.
    const bucket = Math.floor(minutes / 5);
    if (this.lastTickBucket >= 0 && bucket !== this.lastTickBucket && left <= 30 && left > 0 && d.running && !state.paused) {
      Audio.sfx('tick');
    }
    this.lastTickBucket = bucket;

    // ------------------------------------------------ score
    const score = run?.score ?? 0;
    if (this.shownScore < 0 || this.shownScore > score) this.shownScore = score;
    if (this.shownScore < score) this.shownScore = Math.min(score, this.shownScore + Math.max(1, (score - this.shownScore) * dt * 6));
    const shown = Math.floor(this.shownScore);
    this.scoreLabel.setText(`POENG ${shown}`);
    this.scoreLabel.setColor(shown < score ? CSS.good : CSS.ink);
    const record = state.record;
    if (score > record && record > 0) this.recordLabel.setText('NY REKORD!').setColor(CSS.good);
    else this.recordLabel.setText(`REKORD ${Math.max(record, 0)}`).setColor(CSS.muted);
  }
}
