import Phaser from 'phaser';
import { BaseMinigame } from './BaseMinigame';
import { COLORS, CSS, termText } from '../ui/theme';
import { Audio } from '../audio/Audio';

/** One line in the pull request. `reason` is set for lines that should be rejected. */
interface LineDef {
  code: string;
  reason?: string;
}

type RowState = 'pending' | 'approved' | 'rejected' | 'missed';

interface Row {
  def: LineDef;
  bad: boolean;
  /** y of the row at scroll = 0. */
  baseY: number;
  state: RowState;
  box: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Rectangle;
  badge: Phaser.GameObjects.Text;
  strike: Phaser.GameObjects.Rectangle;
}

// ---------------------------------------------------------------------------
// The review checklist. Each round a few rules are picked and shown on screen;
// a line is bad if (and only if) it breaks one of them. So the game is about
// spotting what is on the list, not about knowing the language.
//
// Keep code <= 46 characters so it fits between the line number and the badge,
// and labels <= 24 characters so they fit on the checklist.
// ---------------------------------------------------------------------------

interface Rule {
  id: string;
  /** Shown on the checklist. */
  label: string;
  /** Shown when a line is rejected, or slips through. */
  why: string;
  /** Lines that break the rule. At least three. */
  bad: string[];
  /** Fine lines that look a bit like it. Used from level 2 to keep the player honest. */
  lookalikes?: string[];
  /** Can be spotted at a glance: these are the rules used on level 1. */
  easy?: boolean;
}

const RULES: Rule[] = [
  {
    id: 'log',
    label: 'console.log',
    why: 'console.log glemt i koden',
    easy: true,
    bad: ["console.log('virker dette??');", 'console.log(kunde.passord);', "console.log('her 1'); // debug", 'console.log(JSON.stringify(alt));'],
    lookalikes: ["logger.info('Leveranse startet');", 'logger.warn(feil.melding);'],
  },
  {
    id: 'todo',
    label: 'TODO og FIXME',
    why: 'huskelapp glemt i koden',
    easy: true,
    bad: ['// TODO: fiks før final', '// TODO: fjern før demo for kunden!!', '// FIXME: virker bare på min maskin', '// TODO: spør Thorvald hva dette gjør'],
    lookalikes: ['// Sjekker at kunden finnes før vi leverer', '// Frist: 16:00, ikke forhandlingsbart'],
  },
  {
    id: 'secret',
    label: 'passord i klartekst',
    why: 'hemmelighet rett i koden',
    easy: true,
    bad: ["const passord = 'Sommer2024!';", "const apiKey = 'sk-live-9f8e7d6c5b';", "const token = 'hemmelig-123';", "db.login('admin', 'admin123');"],
    lookalikes: ['const passord = process.env.DB_PASSORD;', 'const apiKey = hentFraVault();'],
  },
  {
    id: 'debug',
    label: 'debugger og alert',
    why: 'feilsøking glemt igjen',
    easy: true,
    bad: ['debugger;', "alert('Hei Thorvald, nå er den final!');", "alert('test 123');", 'debugger; // glemte denne'],
  },
  {
    id: 'shout',
    label: 'FINAL (store bokstaver)',
    why: 'versjonsnavn fra helvete',
    easy: true,
    bad: ["const versjon = 'final_FINAL_ekte';", "const fil = 'rapport_final_v2_FINAL.docx';", "lagre('final_v3_FINAL_ny.zip');"],
    lookalikes: ["return versjoner.at(-1) ?? 'final';", 'type Versjon = `final_v${number}`;'],
  },
  {
    id: 'ignore',
    label: '@ts-ignore',
    why: '@ts-ignore skjuler feil',
    bad: ['// @ts-ignore  (jeg stoler på meg selv)', '// @ts-ignore: fikser det etter final', '// @ts-ignore'],
  },
  {
    id: 'any',
    label: 'typen any',
    why: 'any: typesikkerhet borte',
    bad: ['let data: any = hentKunde();', 'function lever(v: any) {', 'const svar = resultat as any;'],
    lookalikes: ['let data: Kunde = hentKunde();', 'const company = kunde.firma;'],
  },
  {
    id: 'catch',
    label: 'tom catch',
    why: 'catch som svelger feilen',
    bad: ['try { lever(); } catch {}', 'try { deploy(); } catch (e) {}', 'catch (e) { /* skjer ikke i prod */ }'],
    lookalikes: ['catch (e) { logger.error(e); throw e; }'],
  },
  {
    id: 'assign',
    label: '= i en if (ikke ===)',
    why: '= i stedet for ===',
    bad: ["if (frist = '16:00') leverNå();", 'if (liste.length = 0) return;', 'if (status = ferdig) lever();'],
    lookalikes: ['if (liste.length === 0) return;', "if (frist === '16:00') leverNå();"],
  },
  {
    id: 'loose',
    label: '== (skal være ===)',
    why: '== i stedet for ===',
    bad: ["const erFinal = versjon == 'final';", 'if (antall == 0) return;', "if (svar == 'ja') lever();"],
    lookalikes: ["const erFinal = versjon === 'final';", 'if (antall === 0) return;'],
  },
  {
    id: 'loop',
    label: '<= i en for-løkke',
    why: 'løkka går ett hakk for langt',
    bad: ['for (let i = 0; i <= liste.length; i++) {', 'for (let j = 0; j <= filer.length; j++) {', 'for (let n = 0; n <= krav.length; n++) {'],
    lookalikes: ['for (let i = 0; i < liste.length; i++) {', 'if (forsøk <= 3) prøvIgjen();'],
  },
  {
    id: 'prod',
    label: 'http://prod',
    why: 'hardkodet prod-adresse',
    bad: ["const url = 'http://prod-db/admin';", "fetch('http://prod-server/slett-alt');", "const api = 'http://prod.kunde.no/v1';"],
    lookalikes: ['const url = config.apiUrl;', "const url = 'https://test.kunde.no/v1';"],
  },
  {
    id: 'timeout',
    label: 'setTimeout',
    why: 'setTimeout-hack',
    bad: ['setTimeout(lever, 0); // fikser race', 'setTimeout(prøvIgjen, 5000);', 'setTimeout(() => location.reload(), 99);'],
    lookalikes: ['await ventPåBygg();'],
  },
];

/** Lines that break no rule at all. */
const GOOD_PLAIN: string[] = [
  "const frist = '16:00';",
  'export function leverFinal(v: Versjon) {',
  "if (!kunde) throw new Error('Mangler kunde');",
  "await git.push('origin', 'main');",
  "import { Thorvald } from './sjefer';",
  'const viktige = saker.filter((s) => s.viktig);',
  "const navn = bruker?.navn ?? 'Konsulent';",
  'for (const linje of diff) sjekk(linje);',
  'if (kaffe < 1) await hentKaffe();',
  "return { status: 'ferdig', versjon };",
  'const grønt = tester.every((t) => t.ok);',
  'if (err) { logger.warn(err); return; }',
  'await Promise.all(oppgaver.map(lagre));',
  'const sum = timer.reduce((a, b) => a + b, 0);',
  'export const MAKS_FORSØK = 3;',
];

const BRANCHES = [
  'feature/final_v2_FINAL',
  'hotfix/final_ekte',
  'thorvald/bare-en-liten-ting',
  'fix/final_v3_denne_gangen',
  'feature/siste-endring-lover',
];

const APPROVE_MSGS = ['LGTM', 'Ser greit ut', 'Ship it', 'Godkjent'];

const KEYWORDS = new Set([
  'const', 'let', 'var', 'if', 'else', 'return', 'for', 'of', 'in', 'await', 'async', 'function', 'export',
  'import', 'from', 'type', 'try', 'catch', 'throw', 'new', 'default', 'while', 'true', 'false', 'null',
  'undefined', 'debugger', 'NaN',
]);

const ROW_H = 30;
const TOP_H = 28;
const BOTTOM_H = 50;
const CODE_SIZE = 20;
const BOOST = 520; // px/s extra scroll when the next line is still hidden
const EDITOR_BG = 0x14151f;
const ROW_BG = 0x1c2a22;
const ROW_OK = 0x1f4d2a;
const ROW_BAD = 0x4d1f26;

/** Seconds per line the conveyor moves (also the minimum pace the player must keep). */
const PACE: Record<1 | 2 | 3, number> = { 1: 1.25, 2: 1.25, 3: 1.2 };
const COUNT: Record<1 | 2 | 3, number> = { 1: 6, 2: 9, 3: 12 };
/** How many rules are on the checklist, and how many look-alike lines are mixed in. */
const RULE_COUNT: Record<1 | 2 | 3, number> = { 1: 2, 2: 3, 3: 4 };
const LOOKALIKES: Record<1 | 2 | 3, number> = { 1: 0, 2: 2, 3: 4 };
/** Width of the checklist on the right. */
const SIDE_W = 214;

function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Very small TS syntax highlighter: returns [text, color] chunks. */
function highlight(code: string): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  const re = /(\/\/.*$)|('(?:[^'\\]|\\.)*'|`[^`]*`|"[^"]*")|(\d+(?:\.\d+)?)|([\p{L}_$][\p{L}\d_$]*)|(\s+|.)/gu;
  let m: RegExpExecArray | null;
  const push = (t: string, col: string): void => {
    const last = out[out.length - 1];
    if (last && last[1] === col) last[0] += t;
    else out.push([t, col]);
  };
  while ((m = re.exec(code)) !== null) {
    if (m[1]) push(m[1], CSS.comment);
    else if (m[2]) push(m[2], CSS.string);
    else if (m[3]) push(m[3], CSS.string);
    else if (m[4]) push(m[4], KEYWORDS.has(m[4]) ? CSS.keyword : CSS.code);
    else push(m[0], CSS.code);
  }
  return out;
}

export class CodeReviewMinigame extends BaseMinigame {
  protected readonly title = 'KODEGJENNOMGANG';
  protected readonly controls = 'A/←: godkjenn  ·  R/→: avvis  ·  Mus: klikk knappene';

  private rows: Row[] = [];
  private rules: Rule[] = [];
  /** Width of the code rows (the content minus the checklist). */
  private rowW = 0;
  private cur = 0;
  private mistakes = 0;
  private maxMistakes = 2;
  private scroll = 0;
  private speed = 0;
  private exitY = 0;
  private windowBottom = 0;
  private highlightBox: Phaser.GameObjects.Rectangle | null = null;
  private cursor: Phaser.GameObjects.Text | null = null;
  private progressTxt: Phaser.GameObjects.Text | null = null;
  private feedbackTxt: Phaser.GameObjects.Text | null = null;

  constructor() {
    super('mg-code-review');
  }

  protected prepareChecklist(): readonly string[] {
    const pool = this.level === 1 ? RULES.filter((r) => r.easy) : RULES;
    this.rules = shuffle(pool).slice(0, RULE_COUNT[this.level]);
    return this.rules.map((rule) => rule.label);
  }

  protected build(): void {
    const c = this.content;
    this.rows = [];
    this.rowW = c.width - SIDE_W;
    this.cur = 0;
    this.mistakes = 0;
    this.maxMistakes = this.level === 3 ? 1 : 2;
    this.scroll = 0;
    this.speed = ROW_H / PACE[this.level];
    this.exitY = c.y + TOP_H + 6;
    this.windowBottom = c.bottom - BOTTOM_H;
    this.highlightBox = null;
    this.cursor = null;
    this.progressTxt = null;
    this.feedbackTxt = null;

    // Editor background.
    this.add.rectangle(c.x, c.y, c.width, c.height, EDITOR_BG).setOrigin(0).setDepth(0);

    // Build the PR.
    const defs = this.pickLines();
    // Row 0 slides out after ~2.5 lines of time if nobody judges it.
    const missY = this.exitY - ROW_H / 2;
    const firstY = missY + 2.5 * ROW_H;
    const lineStart = 40 + Math.floor(Math.random() * 300);
    defs.forEach((d, i) => {
      this.rows.push(this.makeRow(d, firstY + i * ROW_H, lineStart + i));
    });

    // Hint: red square on lines to reject (first one only on hint level 'one').
    let hinted = false;
    for (const r of this.rows) {
      if (r.bad && this.takeHint()) {
        hinted = true;
        const marker = this.add.rectangle(5, ROW_H / 2 - 2, 6, 6, COLORS.bad).setOrigin(0.5);
        r.box.add(marker);
      }
    }

    // Covers (act as a mask for rows sliding in/out) — drawn above the rows.
    this.add.rectangle(c.x, c.y, c.width, TOP_H, COLORS.panelLight).setOrigin(0).setDepth(5);
    this.add.rectangle(c.x, this.windowBottom, c.width, c.bottom - this.windowBottom, COLORS.panel).setOrigin(0).setDepth(5);

    // The checklist: what is not allowed in this pull request.
    const sx = c.x + this.rowW;
    const sy = c.y + TOP_H;
    const sh = this.windowBottom - sy;
    this.add.rectangle(sx, sy, SIDE_W, sh, 0x10111a).setOrigin(0).setDepth(5);
    this.add.rectangle(sx, sy, 1, sh, COLORS.border).setOrigin(0).setDepth(5);
    termText(this, sx + 10, sy + 6, 'SJEKKLISTE', 20, CSS.warn).setDepth(6);
    termText(this, sx + 10, sy + 28, 'Avvis linjer med:', 18, CSS.muted).setDepth(6);
    let ry = sy + 52;
    for (const rule of this.rules) {
      termText(this, sx + 10, ry, 'x', 18, CSS.bad).setDepth(6);
      termText(this, sx + 26, ry, rule.label, 18, CSS.ink).setDepth(6);
      ry += 22;
    }
    termText(this, sx + 10, ry + 6, 'Alt annet: godkjenn', 18, CSS.good).setDepth(6);

    // Top bar: PR title + progress.
    const branch = BRANCHES[Math.floor(Math.random() * BRANCHES.length)];
    termText(this, c.x + 8, c.y + 4, `PR #${this.mg.issueNumber}: ${branch} → main`, 20, CSS.keyword).setDepth(6);
    this.progressTxt = termText(this, c.right - 8, c.y + 4, '', 20, CSS.ink).setOrigin(1, 0).setDepth(6);

    // Merge line: lines that cross it are merged as-is.
    const dash = this.add.graphics().setDepth(6);
    dash.fillStyle(COLORS.bad, 0.8);
    for (let x = c.x; x < c.x + this.rowW; x += 12) dash.fillRect(x, this.exitY - 3, 6, 2);

    // Current-line highlight.
    this.highlightBox = this.add
      .rectangle(c.x, 0, this.rowW, ROW_H - 4)
      .setOrigin(0)
      .setStrokeStyle(2, COLORS.accent)
      .setDepth(3);
    this.cursor = termText(this, c.x - 12, 0, '>', CODE_SIZE, CSS.accent).setDepth(3);

    // Buttons.
    const by = this.windowBottom + 8;
    const bw = 190;
    const bh = BOTTOM_H - 12;
    this.makeButton(c.x, by, bw, bh, '[A] GODKJENN', COLORS.good, CSS.good, () => this.judge(true));
    this.makeButton(c.right - bw, by, bw, bh, 'AVVIS [R]', COLORS.bad, CSS.bad, () => this.judge(false));

    this.feedbackTxt = termText(this, c.centerX, by, 'Avvis det på sjekklista. Godkjenn resten.', 18, CSS.muted)
      .setOrigin(0.5, 0)
      .setDepth(6);
    if (hinted) {
      this.hintComment(c.centerX, by + 18, 'rød firkant = avvis', 18).setOrigin(0.5, 0).setDepth(6);
    }

    // Keyboard.
    const kb = this.input.keyboard;
    kb?.on('keydown-A', () => this.judge(true));
    kb?.on('keydown-LEFT', () => this.judge(true));
    kb?.on('keydown-R', () => this.judge(false));
    kb?.on('keydown-RIGHT', () => this.judge(false));

    this.updateProgress();
    this.layoutRows();
  }

  protected tick(dt: number): void {
    const row = this.rows[this.cur];
    if (!row) return;
    let ds = this.speed * dt;
    // Fast-forward when the player is ahead and the next line is still hidden.
    const readyY = this.windowBottom - ROW_H;
    const y = this.rowY(row);
    if (y > readyY) ds = Math.max(ds, Math.min(y - readyY, ds + BOOST * dt));
    this.scroll += ds;

    // Missed lines: slid past the merge line without a verdict.
    const missY = this.exitY - ROW_H / 2;
    while (!this.isFinished && this.rows[this.cur] && this.rowY(this.rows[this.cur]) < missY) {
      this.resolve(this.rows[this.cur], 'missed', false);
    }
    this.layoutRows();
  }

  /** Thorvald twist: ChatGPT reviews the current line correctly. */
  protected autoStep(): void {
    const row = this.rows[this.cur];
    if (!row || this.isFinished) return;
    this.judge(!row.bad, true);
  }

  // -------------------------------------------------------------------------

  /** Build the pull request from the rules the player already read. */
  private pickLines(): LineDef[] {
    const n = COUNT[this.level];

    // Bad lines: take turns between the rules, so every rule on the list shows up.
    const badCount = Phaser.Math.Clamp(Math.round(n / 2) + Phaser.Math.Between(-1, 1), 2, n - 2);
    const queues = this.rules.map((r) => shuffle(r.bad).map((code): LineDef => ({ code, reason: r.why })));
    const bad: LineDef[] = [];
    for (let i = 0; bad.length < badCount && queues.some((q) => q.length > 0); i++) {
      const next = queues[i % queues.length].shift();
      if (next) bad.push(next);
    }

    // Good lines: a few that resemble the rules on the list, then plain ones.
    const looks = shuffle(this.rules.flatMap((r) => r.lookalikes ?? [])).slice(0, LOOKALIKES[this.level]);
    const plain = shuffle(GOOD_PLAIN).filter((code) => !looks.includes(code));
    const good = [...looks, ...plain].slice(0, n - bad.length).map((code): LineDef => ({ code }));
    return shuffle([...bad, ...good]);
  }

  private makeRow(def: LineDef, baseY: number, lineNo: number): Row {
    const c = this.content;
    const box = this.add.container(c.x, baseY).setDepth(1);
    const bg = this.add.rectangle(0, 0, this.rowW, ROW_H - 4, ROW_BG).setOrigin(0);
    const num = termText(this, 14, 1, String(lineNo), CODE_SIZE, CSS.muted);
    const plus = termText(this, 46, 1, '+', CODE_SIZE, CSS.good);
    box.add([bg, num, plus]);
    let x = 62;
    for (const [t, col] of highlight(def.code)) {
      const txt = termText(this, x, 1, t, CODE_SIZE, col);
      box.add(txt);
      x += txt.width;
    }
    const strike = this.add.rectangle(60, ROW_H / 2 - 2, x - 58, 2, COLORS.bad).setOrigin(0, 0.5).setVisible(false);
    const badge = termText(this, this.rowW - 10, 1, '', CODE_SIZE, CSS.muted).setOrigin(1, 0);
    box.add([strike, badge]);
    return { def, bad: def.reason !== undefined, baseY, state: 'pending', box, bg, badge, strike };
  }

  private makeButton(
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    color: number,
    css: string,
    onClick: () => void,
  ): void {
    const rect = this.add.rectangle(x, y, w, h, COLORS.panelLight).setOrigin(0).setStrokeStyle(2, color).setDepth(6);
    termText(this, x + w / 2, y + h / 2, label, 22, css).setOrigin(0.5).setDepth(7);
    rect.setInteractive({ useHandCursor: true });
    rect.on('pointerover', () => rect.setFillStyle(COLORS.border));
    rect.on('pointerout', () => rect.setFillStyle(COLORS.panelLight));
    rect.on('pointerdown', () => {
      if (this.isFinished) return;
      onClick();
    });
  }

  private rowY(row: Row): number {
    return row.baseY - this.scroll;
  }

  private layoutRows(): void {
    for (const r of this.rows) {
      const y = this.rowY(r);
      r.box.y = Math.round(y);
      const top = Phaser.Math.Clamp((y - this.exitY + ROW_H) / ROW_H, 0, 1);
      const bottom = Phaser.Math.Clamp((this.windowBottom - y) / ROW_H, 0, 1);
      const a = Math.min(top, bottom);
      r.box.setVisible(a > 0);
      r.box.setAlpha(a);
    }
    const row = this.rows[this.cur];
    if (!this.highlightBox || !this.cursor) return;
    if (!row || this.isFinished) {
      this.highlightBox.setVisible(false);
      this.cursor.setVisible(false);
      return;
    }
    const y = Math.round(this.rowY(row));
    const visible = y < this.windowBottom - 4;
    const danger = y - this.exitY < ROW_H * 1.2;
    this.highlightBox.setVisible(visible).setY(y).setStrokeStyle(2, danger ? COLORS.bad : COLORS.accent);
    this.cursor.setVisible(visible).setY(y + 1).setColor(danger ? CSS.bad : CSS.accent);
  }

  private judge(approve: boolean, auto = false): void {
    if (this.isFinished) return;
    const row = this.rows[this.cur];
    if (!row) return;
    // The player can only judge what they can see (ChatGPT sees everything).
    if (!auto && this.rowY(row) > this.windowBottom - ROW_H * 0.6) return;
    this.resolve(row, approve ? 'approved' : 'rejected', approve !== row.bad);
  }

  private resolve(row: Row, state: RowState, correct: boolean): void {
    row.state = state;
    this.cur++;
    const reason = row.def.reason ?? '';
    if (state === 'missed') {
      row.bg.setFillStyle(ROW_BAD);
      row.badge.setText('MISTET').setColor(CSS.bad);
      this.setFeedback(row.bad ? `For treg! ${reason}` : 'For treg! Linja ble aldri vurdert', CSS.bad);
    } else if (state === 'approved') {
      row.bg.setFillStyle(correct ? ROW_OK : ROW_BAD);
      row.badge.setText(correct ? 'GODKJENT' : 'FEIL!').setColor(correct ? CSS.good : CSS.bad);
      this.setFeedback(
        correct ? APPROVE_MSGS[Math.floor(Math.random() * APPROVE_MSGS.length)] : `Slapp gjennom: ${reason}`,
        correct ? CSS.good : CSS.bad,
      );
    } else {
      row.strike.setVisible(true);
      row.bg.setFillStyle(correct ? ROW_OK : ROW_BAD);
      row.badge.setText(correct ? 'AVVIST' : 'FEIL!').setColor(correct ? CSS.warn : CSS.bad);
      this.setFeedback(correct ? `Avvist: ${reason}` : 'Feil! Linja var helt grei', correct ? CSS.good : CSS.bad);
    }

    if (correct) {
      Audio.sfx('blip');
    } else {
      this.mistakes++;
      Audio.sfx('error');
      this.cameras.main.shake(120, 0.004);
    }
    this.updateProgress();
    this.layoutRows();

    if (this.mistakes >= this.maxMistakes) {
      this.lose('mistake');
    } else if (this.cur >= this.rows.length) {
      this.win();
    }
  }

  private setFeedback(text: string, color: string): void {
    this.feedbackTxt?.setText(text).setColor(color);
  }

  private updateProgress(): void {
    const done = Math.min(this.cur, this.rows.length);
    const col = this.mistakes > 0 ? CSS.bad : CSS.ink;
    this.progressTxt?.setText(`Linje ${done}/${this.rows.length}   Feil ${this.mistakes}/${this.maxMistakes}`).setColor(col);
  }
}
