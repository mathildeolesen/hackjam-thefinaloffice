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
// Line pools (keep code <= ~46 chars so it fits next to the badge).
// ---------------------------------------------------------------------------

const BAD_EASY: LineDef[] = [
  { code: "console.log('virker dette??');", reason: 'console.log glemt i koden' },
  { code: '// TODO: fiks før final', reason: 'TODO i final-versjonen' },
  { code: "const passord = 'Sommer2024!';", reason: 'hard-kodet passord' },
  { code: "const versjon = 'final_FINAL_ekte';", reason: 'versjonsnavn fra helvete' },
  { code: 'try { lever(); } catch {}', reason: 'catch {} svelger feilen' },
  { code: 'debugger;', reason: 'debugger glemt igjen' },
  { code: "alert('Hei Thorvald, nå er den final!');", reason: 'alert() i produksjon' },
  { code: "const apiKey = 'sk-live-9f8e7d6c5b';", reason: 'API-nøkkel rett i koden' },
  { code: '// fjern før demo for kunden!!', reason: 'glemt huskelapp' },
  { code: 'console.log(kunde.passord);', reason: 'logger passord!' },
  { code: "const fil = 'rapport_final_v2_FINAL.docx';", reason: 'final_v2_FINAL? nei.' },
];

const BAD_MEDIUM: LineDef[] = [
  { code: 'if (bruker == null) return bruker.navn;', reason: 'null-sjekken er snudd' },
  { code: 'for (let i = 0; i <= liste.length; i++) {', reason: 'off-by-one: <= length' },
  { code: "if (frist = '16:00') leverNå();", reason: '= i stedet for ===' },
  { code: '// @ts-ignore  (jeg stoler på meg selv)', reason: '@ts-ignore skjuler feil' },
  { code: 'let data: any = hentKunde();', reason: 'any: typesikkerhet borte' },
  { code: 'setTimeout(lever, 0); // fikser race', reason: 'setTimeout-hack' },
  { code: 'if (svar != null || svar.ok) send();', reason: '|| skulle vært &&' },
  { code: 'catch (e) { /* skjer ikke i prod */ }', reason: 'svelger feilen' },
  { code: "const url = 'http://prod-db/admin';", reason: 'hard-kodet prod-URL' },
];

const BAD_SUBTLE: LineDef[] = [
  { code: "if (status === 'ferdig' || 'final') {", reason: "|| 'final' er alltid sann" },
  { code: "const frist = new Date('16:00');", reason: 'gir Invalid Date' },
  { code: 'const sortert = timer.sort();', reason: 'sort() sorterer tall som tekst' },
  { code: 'oppgaver.forEach(async (o) => await lagre(o));', reason: 'forEach venter ikke på async' },
  { code: 'if (liste.length = 0) return;', reason: '= i stedet for ===' },
  { code: 'return versjoner[versjoner.length];', reason: 'alltid undefined' },
  { code: 'if (pris === NaN) return 0;', reason: 'NaN === NaN er alltid false' },
  { code: "const kopi = liste; kopi.push('final_v3');", reason: 'muterer originalen' },
  { code: "if (timer > '9') varsleThorvald();", reason: 'sammenligner tall med tekst' },
  { code: "const erFinal = versjon == 'final';", reason: '== i stedet for ===' },
];

const GOOD_PLAIN: LineDef[] = [
  { code: "const frist = '16:00';" },
  { code: 'export function leverFinal(v: Versjon) {' },
  { code: "if (!kunde) throw new Error('Mangler kunde');" },
  { code: "return versjoner.at(-1) ?? 'final';" },
  { code: "await git.push('origin', 'main');" },
  { code: "import { Thorvald } from './sjefer';" },
  { code: 'const viktige = backlog.filter((o) => o.viktig);' },
  { code: "logger.info('Leveranse startet');" },
  { code: "const navn = bruker?.navn ?? 'Konsulent';" },
  { code: 'for (const linje of diff) sjekk(linje);' },
  { code: 'if (kaffe < 1) await hentKaffe();' },
  { code: 'type Versjon = `final_v${number}`;' },
  { code: "return { status: 'ferdig', versjon };" },
  { code: 'const grønt = tester.every((t) => t.ok);' },
  { code: 'if (err) { logger.warn(err); return; }' },
];

/** Fine lines that look suspicious at a glance (level 2+). */
const GOOD_TRICKY: LineDef[] = [
  { code: 'catch (e) { logger.error(e); throw e; }' },
  { code: "if (bruker == null) return 'Ukjent';" },
  { code: 'for (let i = 0; i < liste.length; i++) {' },
  { code: 'const passord = process.env.DB_PASSORD;' },
  { code: 'if (liste.length === 0) return;' },
  { code: 'const sortert = [...timer].sort((a, b) => a - b);' },
  { code: 'await Promise.all(oppgaver.map(lagre));' },
  { code: "if (Number.isNaN(pris)) return 0;" },
  { code: "const erFinal = versjon === 'final';" },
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

  protected build(): void {
    const c = this.content;
    this.rows = [];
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

    // Hint: red dot on buggy lines (first one only on hint level 'one').
    let hinted = false;
    for (const r of this.rows) {
      if (r.bad && this.takeHint()) {
        hinted = true;
        const dot = this.add.rectangle(5, ROW_H / 2 - 2, 6, 6, COLORS.bad).setOrigin(0.5);
        r.box.add(dot);
      }
    }

    // Covers (act as a mask for rows sliding in/out) — drawn above the rows.
    this.add.rectangle(c.x, c.y, c.width, TOP_H, COLORS.panelLight).setOrigin(0).setDepth(5);
    this.add.rectangle(c.x, this.windowBottom, c.width, c.bottom - this.windowBottom, COLORS.panel).setOrigin(0).setDepth(5);

    // Top bar: PR title + progress.
    const branch = BRANCHES[Math.floor(Math.random() * BRANCHES.length)];
    termText(this, c.x + 8, c.y + 4, `PR #${this.mg.issueNumber}: ${branch} → main`, 20, CSS.keyword).setDepth(6);
    this.progressTxt = termText(this, c.right - 8, c.y + 4, '', 20, CSS.ink).setOrigin(1, 0).setDepth(6);

    // Merge line: lines that cross it are merged as-is.
    const dash = this.add.graphics().setDepth(6);
    dash.fillStyle(COLORS.bad, 0.8);
    for (let x = c.x; x < c.right; x += 12) dash.fillRect(x, this.exitY - 3, 6, 2);

    // Current-line highlight.
    this.highlightBox = this.add
      .rectangle(c.x, 0, c.width, ROW_H - 4)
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

    this.feedbackTxt = termText(this, c.centerX, by, 'Avvis linjer med bugs. Godkjenn resten.', 18, CSS.muted)
      .setOrigin(0.5, 0)
      .setDepth(6);
    if (hinted) {
      this.hintComment(c.centerX, by + 18, 'rød prikk = bug', 18).setOrigin(0.5, 0).setDepth(6);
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

  private pickLines(): LineDef[] {
    const n = COUNT[this.level];
    const half = Math.round(n / 2);
    const badCount = Phaser.Math.Clamp(half + Phaser.Math.Between(-1, 1), 2, n - 2);
    let badPool: LineDef[];
    let goodPool: LineDef[];
    if (this.level === 1) {
      badPool = shuffle(BAD_EASY);
      goodPool = shuffle(GOOD_PLAIN);
    } else if (this.level === 2) {
      badPool = [...shuffle(BAD_MEDIUM).slice(0, 3), ...shuffle(BAD_EASY)];
      goodPool = [...shuffle(GOOD_TRICKY).slice(0, 2), ...shuffle(GOOD_PLAIN)];
    } else {
      badPool = [...shuffle(BAD_SUBTLE).slice(0, 4), ...shuffle(BAD_MEDIUM)];
      goodPool = [...shuffle(GOOD_TRICKY).slice(0, 4), ...shuffle(GOOD_PLAIN)];
    }
    const picked = [...badPool.slice(0, badCount), ...goodPool.slice(0, n - badCount)];
    return shuffle(picked);
  }

  private makeRow(def: LineDef, baseY: number, lineNo: number): Row {
    const c = this.content;
    const box = this.add.container(c.x, baseY).setDepth(1);
    const bg = this.add.rectangle(0, 0, c.width, ROW_H - 4, ROW_BG).setOrigin(0);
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
    const badge = termText(this, c.width - 10, 1, '', CODE_SIZE, CSS.muted).setOrigin(1, 0);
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
