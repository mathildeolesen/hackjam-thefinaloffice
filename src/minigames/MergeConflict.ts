import Phaser from 'phaser';
import { BaseMinigame } from './BaseMinigame';
import { COLORS, CSS, termText } from '../ui/theme';
import { Audio } from '../audio/Audio';

/**
 * One conflict: a line of surrounding code (`ctx`) and two candidate lines.
 * `key` is the name the context line introduces; it is highlighted, and the
 * `good` line is the one that uses exactly that name. So the game is matching a
 * highlighted word, not reading code. `tricky` conflicts differ by a letter or
 * two and only show up on level 3.
 * Keep ctx <= ~38 chars and options <= ~30 chars so the rows fit side by side
 * in the 728 px content area. `key` must appear in `ctx` and in `good`.
 */
interface Scenario {
  ctx: string;
  key: string;
  good: string;
  bad: string;
  tricky?: boolean;
}

const SCENARIOS: Scenario[] = [
  { ctx: 'const deadline = "16:00";', key: 'deadline', good: 'if (now > deadline) panic();', bad: 'if (now > frist) panic();' },
  { ctx: 'function deliver(version: string) {', key: 'version', good: 'return ship(version);', bad: 'return ship(versjon);' },
  { ctx: 'const VERSION = "final_v2";', key: 'VERSION', good: 'console.log(VERSION);', bad: 'console.log(VERSJON);' },
  { ctx: 'const ferdig = false; // som alltid', key: 'ferdig', good: 'if (!ferdig) jobbVidere();', bad: 'if (!done) jobbVidere();' },
  { ctx: 'import { bugs } from "./backlog";', key: 'bugs', good: 'bugs.forEach(fix);', bad: 'feil.forEach(fix);' },
  { ctx: 'let kaffe = 0; // kopper i dag', key: 'kaffe', good: 'kaffe++;', bad: 'coffee++;' },
  { ctx: 'function påfyll(kopper: number) {', key: 'kopper', good: 'return kopper * 2;', bad: 'return cups * 2;' },
  { ctx: 'export const KUNDE = "Kari AS";', key: 'KUNDE', good: 'fakturer(KUNDE);', bad: 'fakturer(CUSTOMER);' },
  { ctx: 'const navn = "final_v2_FINAL";', key: 'navn', good: 'release(navn);', bad: 'release(name);' },
  { ctx: 'const filnavn = "final_v2_FINAL_ekte";', key: 'filnavn', good: 'lastOpp(filnavn);', bad: 'lastOpp(filename);' },
  { ctx: 'const møter: string[] = [];', key: 'møter', good: 'møter.length = 0;', bad: 'meetings.length = 0;' },
  { ctx: 'function estimat(timer: number) {', key: 'timer', good: 'return timer * 3;', bad: 'return hours * 3;' },
  { ctx: 'const sjef = "Thorvald";', key: 'sjef', good: 'unngå(sjef);', bad: 'unngå(boss);' },
  { ctx: 'const status = "nesten ferdig";', key: 'status', good: 'rapporter(status);', bad: 'rapporter(state);' },
  { ctx: 'const versjoner = ["final"];', key: 'versjoner', good: 'versjoner.push("final_v2");', bad: 'versions.push("final_v2");' },
  { ctx: 'function sendTilKunde(vedlegg: File) {', key: 'vedlegg', good: 'mail.attach(vedlegg);', bad: 'mail.attach(fil);' },
  { ctx: 'const budsjett = kunde.ramme;', key: 'budsjett', good: 'if (pris > budsjett) varsle();', bad: 'if (pris > budget) varsle();' },
  { ctx: 'const pizza = bestillOvertid();', key: 'pizza', good: 'spis(pizza);', bad: 'spis(lunsj);' },
  // Level 3 only: the wrong one is a letter or two off.
  { ctx: 'const tasks = thorvald.assign();', key: 'tasks', good: 'tasks.push(enOppgaveTil);', bad: 'task.push(enOppgaveTil);', tricky: true },
  { ctx: 'const final_v2 = build();', key: 'final_v2', good: 'deploy(final_v2);', bad: 'deploy(final_v3);', tricky: true },
  { ctx: 'const fil = "rapport_final_v2";', key: 'fil', good: 'lagre(fil + "_FINAL");', bad: 'lagre(file + "_FINAL");', tricky: true },
  { ctx: 'const krav = await jira.hentKrav();', key: 'krav', good: 'krav.forEach(estimer);', bad: 'kravene.forEach(estimer);', tricky: true },
  { ctx: 'const frist = hentFrist();', key: 'frist', good: 'varsle(frist);', bad: 'varsle(first);', tricky: true },
  { ctx: 'const thorvald = finnSjef();', key: 'thorvald', good: 'thorvald.godkjenn(pr);', bad: 'torvald.godkjenn(pr);', tricky: true },
  { ctx: 'import { lever } from "./release";', key: 'lever', good: 'await lever(final_v2);', bad: 'await levere(final_v2);', tricky: true },
  { ctx: 'let forsok = 0; // nummer tre nå', key: 'forsok', good: 'forsok += 1;', bad: 'forsøk += 1;', tricky: true },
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
  /** The context line in three pieces: before the key, the key itself, after it. */
  ctxParts: [Phaser.GameObjects.Text, Phaser.GameObjects.Text, Phaser.GameObjects.Text];
  /** Thin line under the highlighted key. */
  keyLine: Phaser.GameObjects.Rectangle;
  ctxY: number;
  /** x right after the context line (hints are placed to the right of it). */
  ctxEnd: number;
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
    const candidates = SCENARIOS.filter((sc) => this.level === 3 || !sc.tricky);
    const pool = Phaser.Utils.Array.Shuffle(candidates).slice(0, n);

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

      // The context line, with the name that matters highlighted.
      // Each piece is placed after the drawn width of the one before it (the font
      // joins "fi" into one glyph, so counting characters would leave gaps).
      const at = Math.max(0, sc.ctx.indexOf(sc.key));
      const head = sc.ctx.slice(0, at);
      const tail = sc.ctx.slice(at + sc.key.length);
      const before = termText(this, x0 + 2, y - 2, head, 18, CSS.code);
      const keyX = before.x + (head ? before.width : 0);
      const keyTxt = termText(this, keyX, y - 2, sc.key, 18, CSS.warn);
      const after = termText(this, keyX + keyTxt.width, y - 2, tail, 18, CSS.code);
      const ctxParts: Item['ctxParts'] = [before, keyTxt, after];
      const keyLine = this.add.rectangle(keyX, y + ctxH - 5, keyTxt.width, 2, COLORS.warn).setOrigin(0);
      const ctxEnd = after.x + (tail ? after.width : 0);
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

      const item: Item = { sc, goodLeft, resolved: false, rowY, rowH, frame, left, right, leftTxt, rightTxt, ctxParts, keyLine, ctxY: y - 2, ctxEnd, arrow };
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
          const t = this.hintComment(0, it.ctxY + 1, `velg den med ${it.sc.key}`, 16);
          const minX = it.ctxEnd + 14;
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
    this.status?.setText(`-2 s: ${it.sc.key} finnes ikke der!`).setColor(CSS.bad);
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
      const [before, key, after] = it.ctxParts;
      if (it.resolved) {
        for (const t of it.ctxParts) t.setColor(CSS.comment).setAlpha(1);
        it.keyLine.setVisible(false);
        return;
      }
      it.frame.setStrokeStyle(2, COLORS.warn, isActive ? 1 : 0);
      before.setColor(isActive ? CSS.ink : CSS.muted);
      after.setColor(isActive ? CSS.ink : CSS.muted);
      // The key stays yellow, just dimmer until it is this conflict's turn.
      key.setAlpha(isActive ? 1 : 0.6);
      it.keyLine.setVisible(isActive);
      it.left.fillColor = isActive ? BOX_ACTIVE_L : BOX_IDLE;
      it.right.fillColor = isActive ? BOX_ACTIVE_R : BOX_IDLE;
      it.leftTxt.setAlpha(isActive ? 1 : 0.55);
      it.rightTxt.setAlpha(isActive ? 1 : 0.55);
      it.arrow.setText(isActive ? '<>' : '|').setColor(isActive ? CSS.warn : CSS.muted);
    });
  }
}
