import Phaser from 'phaser';
import { BaseMinigame } from './BaseMinigame';
import { COLORS, CSS, termText } from '../ui/theme';
import { Audio } from '../audio/Audio';

/**
 * One conflict: a line of surrounding code (`ctx`) and two candidate lines.
 * `good` is consistent with the context, `bad` is not.
 * Keep ctx <= ~38 chars, options <= ~30 chars and hint <= ~34 chars so the
 * rows fit side by side in the 728 px content area.
 */
interface Scenario {
  ctx: string;
  good: string;
  bad: string;
  hint: string;
}

const SCENARIOS: Scenario[] = [
  { ctx: 'const deadline = "16:00";', good: 'if (now > deadline) panic();', bad: 'if (now > frist) panic();', hint: 'deadline er definert over' },
  { ctx: 'function deliver(version: string) {', good: 'return ship(version);', bad: 'return ship(versjon);', hint: 'parameteren heter version' },
  { ctx: 'const VERSION = "final_v2";', good: 'console.log(VERSION);', bad: 'console.log(VERSJON);', hint: 'konstanten heter VERSION' },
  { ctx: 'function erFerdig(): boolean {', good: 'return false;', bad: 'return "snart";', hint: 'signaturen krever boolean' },
  { ctx: 'const tasks = thorvald.assign();', good: 'tasks.push(enOppgaveTil);', bad: 'task.push(enOppgaveTil);', hint: 'variabelen heter tasks' },
  { ctx: 'import { bugs } from "./backlog";', good: 'bugs.forEach(fix);', bad: 'feil.forEach(fix);', hint: 'bare bugs er importert' },
  { ctx: 'let kaffe = 0; // kopper i dag', good: 'kaffe++;', bad: 'coffee++;', hint: 'variabelen heter kaffe' },
  { ctx: 'const final_v2 = build();', good: 'deploy(final_v2);', bad: 'deploy(final_v3);', hint: 'final_v3 finnes ikke ennå' },
  { ctx: 'function påfyll(kopper: number) {', good: 'return kopper * 2;', bad: 'return cups * 2;', hint: 'parameteren heter kopper' },
  { ctx: 'export const KUNDE = "Kari AS";', good: 'fakturer(KUNDE);', bad: 'fakturer(CUSTOMER);', hint: 'konstanten heter KUNDE' },
  { ctx: 'const navn = "final_v2_FINAL";', good: 'release(navn);', bad: 'release(name);', hint: 'variabelen heter navn' },
  { ctx: 'function filnavn(): string {', good: 'return "final_v2_FINAL_ekte";', bad: 'return 42;', hint: 'signaturen krever string' },
  { ctx: 'const møter: string[] = [];', good: 'møter.length = 0;', bad: 'meetings.length = 0;', hint: 'variabelen heter møter' },
  { ctx: 'const fil = "rapport_final_v2";', good: 'lagre(fil + "_FINAL");', bad: 'lagre(file + "_FINAL");', hint: 'variabelen heter fil' },
  { ctx: 'async function hentKrav() {', good: 'return await jira.get();', bad: 'return await jira.get', hint: 'get må kalles med ()' },
  { ctx: 'function estimat(timer: number) {', good: 'return timer * 3;', bad: 'return timer * 3', hint: 'resten av fila bruker semikolon' },
  { ctx: 'const sjef = "Thorvald";', good: 'unngå(sjef);', bad: 'unngå(boss);', hint: 'variabelen heter sjef' },
  { ctx: 'type Status = "ferdig" | "nesten";', good: 'let s: Status = "nesten";', bad: 'let s: Status = "done";', hint: '"done" er ikke en Status' },
  { ctx: 'const versjoner = ["final"];', good: 'versjoner.push("final_v2");', bad: 'versions.push("final_v2");', hint: 'arrayet heter versjoner' },
  { ctx: 'function sendTilKunde(fil: File) {', good: 'mail.attach(fil);', bad: 'mail.attach(vedlegg);', hint: 'parameteren heter fil' },
];

interface Item {
  sc: Scenario;
  goodLeft: boolean;
  resolved: boolean;
  rowY: number;
  rowH: number;
  frame: Phaser.GameObjects.Rectangle;
  left: Phaser.GameObjects.Rectangle;
  right: Phaser.GameObjects.Rectangle;
  leftTxt: Phaser.GameObjects.Text;
  rightTxt: Phaser.GameObjects.Text;
  ctxTxt: Phaser.GameObjects.Text;
  arrow: Phaser.GameObjects.Text;
}

const EDITOR_BG = 0x1e1e1e;
const BOX_IDLE = 0x2a2d3e;
const BOX_ACTIVE_L = 0x24364a;
const BOX_ACTIVE_R = 0x3d2d26;
const BOX_RESOLVED = 0x1f4d2a;

export class MergeConflictMinigame extends BaseMinigame {
  protected readonly title = 'MERGE-KONFLIKT';
  protected readonly controls = '←/→ eller A/D: velg side  ·  Mus: klikk boksen';

  private items: Item[] = [];
  private active = 0;
  private status: Phaser.GameObjects.Text | null = null;

  constructor() {
    super('mg-merge-conflict');
  }

  protected build(): void {
    const c = this.content;
    this.items = [];
    this.active = 0;
    this.status = null;

    const n = this.level === 1 ? 2 : this.level === 2 ? 3 : 5;
    const pool = Phaser.Utils.Array.Shuffle(SCENARIOS.slice()).slice(0, n);

    // Editor background + gutter.
    const gutterW = 26;
    this.add.rectangle(c.x, c.y, c.width, c.height, EDITOR_BG, 1).setOrigin(0);
    this.add.rectangle(c.x, c.y, gutterW, c.height, 0x161616, 1).setOrigin(0);

    const headerH = 22;
    const gap = 12;
    const x0 = c.x + gutterW + 6;
    const colW = Math.floor((c.right - 6 - x0 - gap) / 2);
    const x1 = x0 + colW + gap;

    termText(this, x0 + 2, c.y + 1, '<<<<<<< HEAD', 18, CSS.keyword);
    termText(this, x1 + 2, c.y + 1, '>>>>>>> feature/final-v2', 18, CSS.string);
    this.status = termText(this, c.right - 6, c.y + 1, '', 18, CSS.muted).setOrigin(1, 0);
    this.add.rectangle(x0, c.y + headerH - 2, c.right - 6 - x0, 1, COLORS.border, 0.6).setOrigin(0);

    const itemH = Math.min(58, Math.floor((c.height - headerH - 2) / n));
    const ctxH = 18;
    const rowH = Math.max(20, Math.min(28, itemH - ctxH - 6));
    const textSize = rowH >= 24 ? 20 : 18;

    pool.forEach((sc, i) => {
      const y = c.y + headerH + 2 + i * itemH;
      const rowY = y + ctxH + 1;
      const goodLeft = Math.random() < 0.5;
      const lineNo = 12 + i * 7 + Phaser.Math.Between(0, 4);

      termText(this, c.x + gutterW - 3, y - 1, String(lineNo), 16, CSS.muted).setOrigin(1, 0).setAlpha(0.6);
      termText(this, c.x + gutterW - 3, rowY + (rowH - 16) / 2 - 1, String(lineNo + 1), 16, CSS.muted).setOrigin(1, 0).setAlpha(0.6);

      const ctxTxt = termText(this, x0 + 2, y - 2, sc.ctx, 18, CSS.code);
      const frame = this.add
        .rectangle(x0 - 3, rowY - 3, colW * 2 + gap + 6, rowH + 6, 0x000000, 0)
        .setOrigin(0)
        .setStrokeStyle(2, COLORS.warn, 0);
      const left = this.add.rectangle(x0, rowY, colW, rowH, BOX_IDLE, 1).setOrigin(0);
      const right = this.add.rectangle(x1, rowY, colW, rowH, BOX_IDLE, 1).setOrigin(0);
      const ty = rowY + (rowH - textSize) / 2 - 1;
      const leftTxt = termText(this, x0 + 6, ty, goodLeft ? sc.good : sc.bad, textSize, CSS.code);
      const rightTxt = termText(this, x1 + 6, ty, goodLeft ? sc.bad : sc.good, textSize, CSS.code);
      const arrow = termText(this, x0 + colW + gap / 2, ty, '|', textSize, CSS.muted).setOrigin(0.5, 0);

      const item: Item = { sc, goodLeft, resolved: false, rowY, rowH, frame, left, right, leftTxt, rightTxt, ctxTxt, arrow };
      this.items.push(item);

      left.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.pick(i, true));
      right.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.pick(i, false));
    });

    // Hint: the first conflict is already resolved; with 'all', every other
    // conflict also gets a "// hint:" comment at the end of its context line.
    if (this.takeHint()) {
      this.resolve(0, true);
      if (this.hint === 'all') {
        this.items.forEach((it, i) => {
          if (i === 0 || !this.takeHint()) return;
          const t = this.hintComment(0, it.ctxTxt.y + 1, it.sc.hint, 16);
          const minX = it.ctxTxt.x + it.ctxTxt.width + 14;
          t.setX(Math.max(minX, c.right - 6 - t.width));
        });
      }
    }
    this.refresh();

    const kb = this.input.keyboard;
    if (kb) {
      const onLeft = (): void => this.pick(this.active, true);
      const onRight = (): void => this.pick(this.active, false);
      kb.on('keydown-LEFT', onLeft);
      kb.on('keydown-A', onLeft);
      kb.on('keydown-RIGHT', onRight);
      kb.on('keydown-D', onRight);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        kb.off('keydown-LEFT', onLeft);
        kb.off('keydown-A', onLeft);
        kb.off('keydown-RIGHT', onRight);
        kb.off('keydown-D', onRight);
      });
    }
  }

  /** Thorvald twist: ChatGPT resolves the current conflict correctly. */
  protected autoStep(): void {
    if (this.isFinished || this.active >= this.items.length) return;
    this.resolve(this.active, false);
  }

  private pick(i: number, left: boolean): void {
    if (this.isFinished || i !== this.active || i >= this.items.length) return;
    const it = this.items[i];
    if (it.resolved) return;
    if (left === it.goodLeft) {
      this.resolve(i, false);
      return;
    }
    // Wrong side: penalty, conflict stays.
    this.timeLeft = Math.max(0, this.timeLeft - 2);
    Audio.sfx('error');
    this.cameras.main.shake(120, 0.004);
    const box = left ? it.left : it.right;
    box.fillColor = COLORS.bad;
    this.status?.setText('-2 s: kompilerer ikke!').setColor(CSS.bad);
    this.time.delayedCall(260, () => {
      if (!it.resolved && !this.isFinished) {
        this.refresh();
      }
    });
  }

  /** Collapse conflict `i` to its correct line in green. */
  private resolve(i: number, silent: boolean): void {
    const it = this.items[i];
    if (!it || it.resolved) return;
    it.resolved = true;

    const fullW = it.right.x + it.right.width - it.left.x;
    it.left.disableInteractive();
    it.right.disableInteractive();
    it.right.setVisible(false);
    it.rightTxt.setVisible(false);
    it.arrow.setVisible(false);
    it.frame.setStrokeStyle(2, COLORS.warn, 0);
    it.left.setSize(fullW, it.rowH);
    it.left.fillColor = BOX_RESOLVED;
    it.leftTxt.setText(`${it.sc.good}  // løst`).setColor(CSS.good).setX(it.left.x + 6);
    if (!silent) {
      it.left.setAlpha(0.3);
      this.tweens.add({ targets: it.left, alpha: 1, duration: 180 });
      Audio.sfx('blip');
    }

    const next = this.items.findIndex((x) => !x.resolved);
    this.active = next === -1 ? this.items.length : next;
    this.refresh();
    if (next === -1 && !silent) this.win();
  }

  private refresh(): void {
    const total = this.items.length;
    const done = this.items.filter((x) => x.resolved).length;
    if (this.status && !this.isFinished) {
      this.status.setText(`${done}/${total} løst`).setColor(done === total ? CSS.good : CSS.muted);
    }
    this.items.forEach((it, i) => {
      const isActive = i === this.active && !it.resolved;
      if (it.resolved) {
        it.ctxTxt.setColor(CSS.comment);
        return;
      }
      it.frame.setStrokeStyle(2, COLORS.warn, isActive ? 1 : 0);
      it.ctxTxt.setColor(isActive ? CSS.ink : CSS.muted);
      it.left.fillColor = isActive ? BOX_ACTIVE_L : BOX_IDLE;
      it.right.fillColor = isActive ? BOX_ACTIVE_R : BOX_IDLE;
      it.leftTxt.setAlpha(isActive ? 1 : 0.55);
      it.rightTxt.setAlpha(isActive ? 1 : 0.55);
      it.arrow.setText(isActive ? '<>' : '|').setColor(isActive ? CSS.warn : CSS.muted);
    });
  }
}
