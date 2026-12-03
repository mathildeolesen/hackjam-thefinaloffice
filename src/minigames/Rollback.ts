import Phaser from 'phaser';
import { BaseMinigame } from './BaseMinigame';
import { COLORS, CSS, termText } from '../ui/theme';
import { Audio } from '../audio/Audio';

interface Commit {
  hash: string;
  msg: string;
  author: string;
  when: string;
  tag: string;
  green: boolean;
  /** Message looks suspicious (WIP, "fikser senere" ...). */
  suspicious: boolean;
  tested: boolean;
}

const COUNTS = [4, 7, 11] as const;
/** Range (inclusive) for the index of the newest green commit, per level. */
const NEWEST_GREEN: readonly (readonly [number, number])[] = [
  [1, 2],
  [2, 4],
  [4, 7],
];
const OLDER_GREEN_P = 0.55;
const TEST_TIME = 0.5;
const SPIN = ['|', '/', '-', '\\'];

const OK_MSGS = [
  'legger til eksport til Excel',
  'fikser skrivefeil i final_v2',
  'refaktorerer, ingen endring i oppførsel',
  'oppdaterer avhengigheter',
  'rydder opp etter standup',
  'flytter knapp 2px til venstre',
  'legger til tester (de består!)',
  'implementerer det Thorvald ba om',
  'bytter farge på logoen igjen',
  'dokumenterer det vi egentlig gjorde',
  'skrur av feature-flagget',
  'oppdaterer README med ny deadline',
  'retter timeføringseksporten',
  'endrer tekst etter møte med kunden',
  'gjør knappen "litt mer pop"',
  'legger inn ny forside fra Thorvald',
];
const BAD_MSGS = [
  'WIP',
  'fikser senere',
  'virker på min maskin',
  'litt usikker på denne',
  'ChatGPT skrev det, ser fint ut',
  'fredagsdeploy',
  'slettet testene som feilet',
  'TODO: få det til å bygge',
  'merge uten review',
  'kommenterte ut hele auth',
  'asdfgh',
  'hotfix av hotfixen',
  'console.log overalt, rydder i morgen',
  'midlertidig løsning (permanent)',
];
const AUTHORS = ['thorvald', 'kari', 'ola', 'ChatGPT', 'meg', 'praktikant', 'lars-erik', 'konsulent2'];
const TAGS = ['final', 'final_v2', 'final_v2_FINAL', 'final_v2_FINAL_ekte', 'final_v3', 'final_FIKSET', 'final_bruk_denne'];

function shuffle<T>(a: readonly T[]): T[] {
  const r = a.slice();
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

function randInt(lo: number, hi: number): number {
  return lo + Math.floor(Math.random() * (hi - lo + 1));
}

function randHash(used: Set<string>): string {
  let s = '';
  do {
    s = '';
    for (let i = 0; i < 7; i++) s += '0123456789abcdef'[Math.floor(Math.random() * 16)];
  } while (used.has(s));
  used.add(s);
  return s;
}

function clock(totalMin: number): string {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
}

export class RollbackMinigame extends BaseMinigame {
  protected readonly title = 'RULL TILBAKE';
  protected readonly controls = 'Piler: velg  ·  Space: kjør bygg  ·  Enter: rull tilbake  ·  Mus: klikk';

  private commits: Commit[] = [];
  private newestGreen = 0;
  private selected = 0;
  private rowTop = 0;
  private rowH = 24;
  private font = 20;
  private hl: Phaser.GameObjects.Graphics | null = null;
  private statusTexts: Phaser.GameObjects.Text[] = [];
  private info: Phaser.GameObjects.Text | null = null;
  private testing = -1;
  private testTimer = 0;
  private spinT = 0;

  constructor() {
    super('mg-rollback');
  }

  protected build(): void {
    this.commits = [];
    this.statusTexts = [];
    this.selected = 0;
    this.testing = -1;
    this.testTimer = 0;
    this.spinT = 0;
    this.hl = null;
    this.info = null;

    this.generate();

    const c = this.content;
    const n = this.commits.length;
    const topH = 26;
    const bottomH = 30;
    this.rowTop = c.y + topH;
    this.rowH = Math.min(30, Math.floor((c.height - topH - bottomH) / n));
    this.font = this.rowH >= 26 ? 22 : this.rowH >= 21 ? 20 : this.rowH >= 18 ? 18 : 16;
    const textDy = Math.floor((this.rowH - this.font) / 2);

    // Editor background.
    const bg = this.add.graphics();
    bg.fillStyle(0x12131c, 1).fillRect(c.x, c.y, c.width, c.height);
    bg.lineStyle(1, COLORS.border, 1).strokeRect(c.x + 0.5, c.y + 0.5, c.width - 1, c.height - 1);
    bg.fillStyle(COLORS.panelLight, 0.5).fillRect(c.x + 1, c.bottom - bottomH, c.width - 2, bottomH - 1);

    termText(this, c.x + 8, c.y + 3, '$ git log --oneline --decorate', 20, CSS.comment);
    this.info = termText(this, c.right - 8, c.y + 3, 'Rull tilbake til nyeste grønne bygg', 20, CSS.muted).setOrigin(1, 0);

    this.hl = this.add.graphics();
    this.drawSel();

    // Columns.
    const x0 = c.x + 8;
    const xHash = x0 + 22;
    const xMsg = xHash + Math.round(this.font * 4);
    const xStatus = c.right - 92;
    const xWhen = xStatus - Math.round(this.font * 2.9);
    const xAuthor = xWhen - Math.round(this.font * 5.4);
    const msgMax = xAuthor - xMsg - 10;

    const marks = this.add.graphics();
    for (let i = 0; i < n; i++) {
      const cm = this.commits[i];
      const y = this.rowTop + i * this.rowH;
      const ty = y + textDy;
      termText(this, xHash, ty, cm.hash, this.font, CSS.warn);
      const msg = termText(this, xMsg, ty, '', this.font, CSS.code);
      const tagTxt = cm.tag ? `(${cm.tag}) ` : '';
      this.fitText(msg, tagTxt, cm.msg, msgMax);
      termText(this, xAuthor, ty, cm.author, this.font, CSS.keyword);
      termText(this, xWhen, ty, cm.when, this.font, CSS.string);
      this.statusTexts.push(termText(this, xStatus, ty, '?', this.font, CSS.muted));

      const zone = this.add.zone(c.x, y, c.width, this.rowH).setOrigin(0).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => {
        if (this.isFinished) return;
        if (this.selected === i) {
          this.runBuild();
        } else {
          this.selected = i;
          Audio.sfx('blip');
          this.drawSel();
        }
      });
    }

    // Hint: suspicious-looking commits that are certainly broken get a red cross.
    let hinted = 0;
    for (let i = 0; i < n; i++) {
      const cm = this.commits[i];
      if (!cm.suspicious || cm.green) continue;
      if (!this.takeHint()) break;
      this.drawCross(marks, x0 + 2, this.rowTop + i * this.rowH + Math.floor((this.rowH - 12) / 2));
      hinted++;
    }
    if (hinted > 0) {
      this.hintComment(c.x + 8, c.bottom - bottomH + 4, 'rødt kryss = garantert rødt bygg', 20);
    }

    // Buttons in the bottom bar.
    const mkBtn = (label: string, right: number, cb: () => void): Phaser.GameObjects.Text => {
      const t = termText(this, right, c.bottom - bottomH + 4, `[ ${label} ]`, 20, CSS.accent)
        .setOrigin(1, 0)
        .setInteractive({ useHandCursor: true });
      t.on('pointerover', () => t.setColor(CSS.ink));
      t.on('pointerout', () => t.setColor(CSS.accent));
      t.on('pointerdown', () => {
        if (!this.isFinished) cb();
      });
      return t;
    };
    const rb = mkBtn('rull tilbake', c.right - 8, () => this.rollBack());
    mkBtn('kjør bygg', rb.x - rb.width - 10, () => this.runBuild());

    const kb = this.input.keyboard;
    const up = (): void => this.move(-1);
    const down = (): void => this.move(1);
    const space = (): void => this.runBuild();
    const enter = (): void => this.rollBack();
    kb?.on('keydown-UP', up);
    kb?.on('keydown-DOWN', down);
    kb?.on('keydown-W', up);
    kb?.on('keydown-S', down);
    kb?.on('keydown-SPACE', space);
    kb?.on('keydown-ENTER', enter);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      kb?.off('keydown-UP', up);
      kb?.off('keydown-DOWN', down);
      kb?.off('keydown-W', up);
      kb?.off('keydown-S', down);
      kb?.off('keydown-SPACE', space);
      kb?.off('keydown-ENTER', enter);
    });
  }

  /** Build a random commit history, newest first. */
  private generate(): void {
    const n = COUNTS[this.level - 1];
    const [lo, hi] = NEWEST_GREEN[this.level - 1];
    this.newestGreen = randInt(lo, Math.min(hi, n - 2));

    const greens: boolean[] = [];
    for (let i = 0; i < n; i++) {
      if (i < this.newestGreen) greens.push(false);
      else if (i === this.newestGreen) greens.push(true);
      else greens.push(i === n - 1 || Math.random() < OLDER_GREEN_P);
    }
    // Make sure there is at least one older green commit as a trap.
    if (!greens.slice(this.newestGreen + 1).some((g) => g)) greens[n - 1] = true;

    // Suspicious messages: mostly on broken commits, rarely on green ones (WIP that happens to build).
    const suspicious = greens.map((g) => Math.random() < (g ? 0.12 : 0.5));
    // At least one suspicious broken commit near the top so the hint has something to show,
    // and at least one innocent-looking broken one (on level 2+) so testing still matters.
    const topBroken = Array.from({ length: this.newestGreen }, (_, i) => i);
    if (!topBroken.some((i) => suspicious[i])) suspicious[topBroken[Math.floor(Math.random() * topBroken.length)]] = true;
    if (this.newestGreen >= 2 && topBroken.every((i) => suspicious[i])) {
      suspicious[topBroken[Math.floor(Math.random() * topBroken.length)]] = false;
    }

    const bad = shuffle(BAD_MSGS);
    const ok = shuffle(OK_MSGS);
    const tags = shuffle(TAGS);
    const used = new Set<string>();
    let t = randInt(15 * 60 + 25, 15 * 60 + 45);
    let tagI = 0;
    for (let i = 0; i < n; i++) {
      const sus = suspicious[i];
      // Version tags sprinkled on a few commits: the version is never final.
      const tag = i === 0 ? 'HEAD -> main' : Math.random() < 0.3 && tagI < tags.length ? tags[tagI++] : '';
      this.commits.push({
        hash: randHash(used),
        msg: sus ? bad[i % bad.length] : ok[i % ok.length],
        author: AUTHORS[Math.floor(Math.random() * AUTHORS.length)],
        when: clock(t),
        tag,
        green: greens[i],
        suspicious: sus,
        tested: false,
      });
      t -= randInt(4, 17);
    }
  }

  /** Set `tag + msg` on the text, trimming the message with "…" until it fits in `maxW`. */
  private fitText(txt: Phaser.GameObjects.Text, tag: string, msg: string, maxW: number): void {
    txt.setText(tag + msg);
    if (txt.width <= maxW) return;
    let m = msg;
    while (m.length > 1 && txt.width > maxW) {
      m = m.slice(0, -1);
      txt.setText(`${tag}${m.trimEnd()}…`);
    }
  }

  private drawCross(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    g.fillStyle(COLORS.bad, 1);
    for (let k = 0; k < 6; k++) {
      g.fillRect(x + k * 2, y + k * 2, 3, 3);
      g.fillRect(x + 10 - k * 2, y + k * 2, 3, 3);
    }
  }

  private move(d: number): void {
    if (this.isFinished) return;
    const n = this.commits.length;
    this.selected = (this.selected + d + n) % n;
    Audio.sfx('blip');
    this.drawSel();
  }

  private drawSel(): void {
    if (!this.hl) return;
    const c = this.content;
    const y = this.rowTop + this.selected * this.rowH;
    this.hl.clear();
    this.hl.fillStyle(0x264f78, 0.85).fillRect(c.x + 2, y, c.width - 4, this.rowH);
    this.hl.fillStyle(COLORS.accent, 1).fillRect(c.x + 2, y, 3, this.rowH);
  }

  private runBuild(): void {
    if (this.isFinished || this.testing >= 0) return;
    const cm = this.commits[this.selected];
    if (cm.tested) {
      Audio.sfx('error');
      return;
    }
    this.testing = this.selected;
    this.testTimer = TEST_TIME;
    this.spinT = 0;
    Audio.sfx('blip');
    this.statusTexts[this.testing].setText(`${SPIN[0]} bygger`).setColor(CSS.warn);
  }

  private rollBack(): void {
    if (this.isFinished) return;
    const i = this.selected;
    const cm = this.commits[i];
    if (i === this.newestGreen) {
      this.info?.setText(`git reset --hard ${cm.hash}`).setColor(CSS.good);
      this.win();
      return;
    }
    if (!cm.green) this.info?.setText('Bygget er rødt. Prod er nede.').setColor(CSS.bad);
    else this.info?.setText('Det finnes et nyere grønt bygg!').setColor(CSS.bad);
    if (!cm.tested) {
      this.statusTexts[i].setText(cm.green ? 'grønn' : 'rød').setColor(cm.green ? CSS.good : CSS.bad);
    }
    this.lose('mistake');
  }

  protected tick(dt: number): void {
    if (this.testing < 0) return;
    this.testTimer -= dt;
    this.spinT += dt;
    const t = this.statusTexts[this.testing];
    if (this.testTimer > 0) {
      t.setText(`${SPIN[Math.floor(this.spinT * 12) % SPIN.length]} bygger`);
      return;
    }
    const cm = this.commits[this.testing];
    cm.tested = true;
    t.setText(cm.green ? 'grønn' : 'rød').setColor(cm.green ? CSS.good : CSS.bad);
    this.testing = -1;
    Audio.sfx(cm.green ? 'select' : 'error');
  }
}
