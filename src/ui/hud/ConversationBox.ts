import Phaser from 'phaser';
import { state } from '../../core/GameState';
import { PEOPLE } from '../../data/people';
import type { ConversationState } from '../../core/types';
import { COLORS, CSS, pixelText, termText } from '../theme';
import { HUD_DEPTH } from './hudUtil';
import { FACE_SIZE, personFaceKey } from './faces';

const BOX = { x: 140, y: 398, w: 680, h: 102 };
const PORTRAIT = 80;
const TEXT_X = BOX.x + 14 + PORTRAIT + 14;
const TEXT_W = BOX.x + BOX.w - 14 - TEXT_X;
const CHARS_PER_SECOND = 80;
/** Reading speed used to decide how long the box lingers after the conversation. */
const READ_CHARS_PER_SECOND = 22;
/** The box never lingers longer than this, however long the line is. */
const MAX_LINGER = 3.2;

/**
 * Dialogue box at the bottom of the office area while someone is talking to the
 * player: portrait, name + role, the line (typewriter), remaining time and "[N] Si nei".
 */
export class ConversationBox {
  private readonly scene: Phaser.Scene;
  private readonly root: Phaser.GameObjects.Container;
  private readonly frame: Phaser.GameObjects.Graphics;
  private readonly bar: Phaser.GameObjects.Graphics;
  private portrait: Phaser.GameObjects.Image | null = null;
  private readonly nameText: Phaser.GameObjects.Text;
  private readonly roleText: Phaser.GameObjects.Text;
  private readonly lineText: Phaser.GameObjects.Text;
  private readonly sayNoHint: Phaser.GameObjects.Text;
  private readonly stamp: Phaser.GameObjects.Text;

  private bound: ConversationState | null = null;
  /** Copy of the last values, so the box can fade out after the conversation ended. */
  private line = '';
  /** Seconds the current line has been on screen. */
  private lineAge = 0;
  private typed = 0;
  private sayNo: ConversationState['sayNo'] = null;
  private frac = 1;
  private visibleAmount = 0;
  private holdAfterEnd = 0;
  private stampPop = 0;
  private time = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.root = scene.add.container(0, 0).setDepth(HUD_DEPTH.conversation).setVisible(false).setAlpha(0);
    this.frame = scene.add.graphics();
    this.bar = scene.add.graphics();
    this.nameText = pixelText(scene, TEXT_X, BOX.y + 12, '', 16, CSS.warn);
    this.roleText = termText(scene, TEXT_X, BOX.y + 8, '', 20, CSS.muted);
    this.lineText = termText(scene, TEXT_X, BOX.y + 34, '', 24, CSS.ink).setWordWrapWidth(TEXT_W, true).setLineSpacing(-4);
    this.sayNoHint = pixelText(scene, BOX.x + BOX.w - 14, BOX.y + 14, '[N] Si nei', 8, CSS.warn).setOrigin(1, 0);
    this.stamp = pixelText(scene, BOX.x + BOX.w - 94, BOX.y + 18, '', 16, CSS.good)
      .setOrigin(0.5)
      .setStroke('#000000', 4)
      .setVisible(false);
    this.root.add([this.frame, this.bar, this.nameText, this.roleText, this.lineText, this.sayNoHint, this.stamp]);
  }

  /** Re-read the conversation from the state now (called on conversation events). */
  sync(): void {
    const c = state.day?.conversation ?? null;
    if (c && c !== this.bound) this.bind(c);
    if (!c && this.bound) this.unbind();
  }

  private bind(c: ConversationState): void {
    this.bound = c;
    this.holdAfterEnd = 0;
    this.line = '';
    this.sayNo = null;
    this.stamp.setVisible(false);
    this.root.setVisible(true);

    const hostile = c.personId === 'thorvald';
    this.frame.clear();
    const border = hostile ? COLORS.bad : COLORS.accent;
    this.frame.fillStyle(0x000000, 0.45).fillRect(BOX.x + 4, BOX.y + 4, BOX.w, BOX.h);
    this.frame.fillStyle(border, 1).fillRect(BOX.x, BOX.y, BOX.w, BOX.h);
    this.frame.fillStyle(COLORS.panel, 1).fillRect(BOX.x + 2, BOX.y + 2, BOX.w - 4, BOX.h - 4);
    // Portrait frame.
    const px = BOX.x + 12;
    const py = BOX.y + 10;
    this.frame.fillStyle(border, 1).fillRect(px, py, PORTRAIT + 4, PORTRAIT + 4);
    this.frame.fillStyle(COLORS.bg, 1).fillRect(px + 2, py + 2, PORTRAIT, PORTRAIT);
    // Speech-bubble tail pointing up into the office.
    this.frame.fillStyle(border, 1).fillRect(BOX.x + 40, BOX.y - 6, 12, 6);
    this.frame.fillStyle(COLORS.panel, 1).fillRect(BOX.x + 42, BOX.y - 4, 8, 6);

    this.portrait?.destroy();
    this.portrait = null;
    const bigPortrait = hostile && this.scene.textures.exists('portrait-thorvald');
    const key = bigPortrait ? 'portrait-thorvald' : personFaceKey(this.scene, c.personId);
    if (this.scene.textures.exists(key)) {
      const img = this.scene.add.image(px + 2, py + 2, key).setOrigin(0);
      if (bigPortrait) img.setDisplaySize(PORTRAIT, PORTRAIT);
      else img.setScale(PORTRAIT / FACE_SIZE);
      this.portrait = img;
      this.root.add(img);
    }

    const role = PEOPLE[c.personId]?.role ?? '';
    this.nameText.setText(c.name.toUpperCase()).setColor(hostile ? CSS.bad : CSS.warn);
    const showRole = role && role.toLowerCase() !== c.name.toLowerCase();
    this.roleText.setText(showRole ? `· ${role}` : '');
    this.roleText.setX(TEXT_X + this.nameText.width + 10);
  }

  private unbind(): void {
    this.bound = null;
    // The player is free to walk again, but the box lingers until the line has had
    // time to be read. Short conversations would otherwise close mid-sentence.
    const needed = 0.6 + this.line.length / READ_CHARS_PER_SECOND;
    this.holdAfterEnd = Phaser.Math.Clamp(needed - this.lineAge, 0.3, MAX_LINGER);
    this.frac = 0;
  }

  update(dt: number): void {
    this.time += dt;
    this.sync();
    const c = this.bound;

    if (c) {
      if (c.line !== this.line) {
        this.line = c.line;
        this.lineAge = 0;
        this.typed = 0;
        // Long lines get a smaller font so they fit above the time bar.
        this.lineText.setFontSize(24).setText(c.line);
        if (this.lineText.height > 50) this.lineText.setFontSize(20);
        this.lineText.setText('');
      }
      if (c.sayNo !== this.sayNo) {
        this.sayNo = c.sayNo;
        if (c.sayNo) {
          this.stamp
            .setText(c.sayNo === 'respected' ? 'Respektert!' : 'Overkjørt!')
            .setColor(c.sayNo === 'respected' ? CSS.good : CSS.bad)
            .setVisible(true);
          this.stampPop = 1;
        }
      }
      this.frac = c.total > 0 ? Phaser.Math.Clamp(c.remaining / c.total, 0, 1) : 0;
      this.visibleAmount = Math.min(1, this.visibleAmount + dt * 6);
    } else if (this.holdAfterEnd > 0) {
      this.holdAfterEnd -= dt;
    } else {
      this.visibleAmount = Math.max(0, this.visibleAmount - dt * 5);
    }

    if (this.visibleAmount <= 0) {
      if (this.root.visible) this.root.setVisible(false);
      return;
    }
    this.lineAge += dt;
    this.root.setVisible(true).setAlpha(this.visibleAmount);
    this.root.y = Math.round((1 - this.visibleAmount) * 16);

    // Typewriter.
    if (this.typed < this.line.length) {
      this.typed = Math.min(this.line.length, this.typed + dt * CHARS_PER_SECOND);
      this.lineText.setText(this.line.slice(0, Math.floor(this.typed)));
    }

    // Say-no hint / stamp.
    this.sayNoHint.setVisible(!this.sayNo && !!c);
    if (!this.sayNo) this.sayNoHint.setAlpha(Math.floor(this.time * 2.5) % 2 === 0 ? 1 : 0.45);
    if (this.stamp.visible) {
      this.stampPop = Math.max(0, this.stampPop - dt * 4);
      this.stamp.setScale(1 + this.stampPop * 0.8).setAngle(-6 + this.stampPop * 10);
    }

    // Remaining-time bar.
    const bx = TEXT_X;
    const by = BOX.y + BOX.h - 12;
    const bw = TEXT_W;
    const g = this.bar;
    g.clear();
    g.fillStyle(COLORS.bg, 1).fillRect(bx, by, bw, 6);
    const col = this.frac < 0.25 ? COLORS.good : this.sayNo === 'overruled' ? COLORS.bad : COLORS.accent;
    g.fillStyle(col, 1).fillRect(bx, by, Math.round(bw * this.frac), 6);
    g.fillStyle(0xffffff, 0.25).fillRect(bx, by, Math.round(bw * this.frac), 2);
  }
}
