import Phaser from 'phaser';
import { BaseMinigame } from './BaseMinigame';
import { COLORS, CSS, termText } from '../ui/theme';
import { Audio } from '../audio/Audio';
import { MINIGAMES } from '../data/minigames';

interface FileRow {
  name: string;
  /** Minutes since epoch (UTC, used as "local" fake time). */
  time: number;
  size: string;
}

interface FileType {
  ext: string;
  label: string;
  color: number;
}

/** Level 1 & 2: names that all claim to be the final one. */
const EASY_NAMES = [
  'final',
  'final_v2',
  'final_FINAL',
  'final_v3',
  'final_ny',
  'endelig',
  'final_FERDIG',
  'final_ekte',
  'final_sist',
  'final (kopi)',
  'final_v2_ok',
  'final_THv_innspill',
  'final_godkjent',
  'final_ikke_rør',
];

/** Level 3: almost identical names. */
const HARD_NAMES = [
  'final_v2_FINAL',
  'final_v2_FINAL(1)',
  'final_v2_FlNAL',
  'final_v2_FINAL_ekte',
  'final_v2_FINAL_ekte2',
  'final_v2_FINAL-kopi',
  'final_v2_F1NAL',
  'final_v2_FINAL_nå',
  'final_v2_FINAL (2)',
  'final_v2_FINAL_ok',
];

const TYPES: FileType[] = [
  { ext: '.docx', label: 'Word-dok.', color: COLORS.keyword },
  { ext: '.pptx', label: 'PowerPoint', color: COLORS.string },
  { ext: '.xlsx', label: 'Excel-ark', color: COLORS.good },
  { ext: '.zip', label: 'ZIP-arkiv', color: COLORS.warn },
];

const PATHS = [
  'C:\\Kunder\\Statens_Etat\\Leveranse\\FINAL',
  'C:\\Prosjekter\\Kunde_AS\\Leveranse\\Endelig',
  'C:\\Users\\konsulent\\Desktop\\NY MAPPE (3)',
  '\\\\fellesdisk\\Prosjekt\\Til_Thorvald\\final',
];

const DAY = 1440;
const GREY = '#4a4f66';

function pad(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

/** Norwegian explorer-style timestamp, e.g. "03.12.2026 14:07". */
function fmt(mins: number): string {
  const d = new Date(mins * 60000);
  return `${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}.${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

export class WhichFinalMinigame extends BaseMinigame {
  protected readonly title = MINIGAMES['which-final'].title;
  protected readonly controls = 'Piltaster: velg  ·  Enter: åpne  ·  Mus: klikk';

  private files: FileRow[] = [];
  private type: FileType = TYPES[0];
  private answer = 0;
  private sel = 0;
  private rowH = 30;
  private top = 0;
  private cursor: Phaser.GameObjects.Rectangle | null = null;
  private timeX = 0;

  constructor() {
    super('mg-which-final');
  }

  protected build(): void {
    const c = this.content;
    this.files = [];
    this.answer = 0;
    this.sel = 0;
    this.cursor = null;
    this.type = Phaser.Utils.Array.GetRandom(TYPES) as FileType;

    const count = this.level === 1 ? 3 : this.level === 2 ? 5 : 7;
    this.makeFiles(count);

    // Layout: path bar, column header, rows, instruction line.
    const pathH = 22;
    const headY = c.y + pathH + 3;
    this.top = headY + 26;
    const footY = c.bottom - 22;
    this.rowH = Math.max(22, Math.min(32, Math.floor((footY - 4 - this.top) / count)));
    const font = Math.min(22, this.rowH - 4);

    const colName = c.x + 34;
    const colTime = c.x + 330;
    this.timeX = colTime;
    const colType = c.x + 510;
    const colSize = c.x + 630;

    // Explorer window chrome (dark editor style).
    const g = this.add.graphics();
    g.fillStyle(0x1e1e1e, 1).fillRect(c.x, c.y, c.width, c.height);
    g.lineStyle(1, COLORS.border, 1).strokeRect(c.x + 0.5, c.y + 0.5, c.width - 1, c.height - 1);
    g.fillStyle(COLORS.panelLight, 1).fillRect(c.x, c.y, c.width, pathH);
    // Tiny folder icon in the path bar.
    g.fillStyle(COLORS.warn, 1).fillRect(c.x + 6, c.y + 7, 6, 3).fillRect(c.x + 6, c.y + 9, 14, 9);
    termText(this, c.x + 26, c.y + 1, Phaser.Utils.Array.GetRandom(PATHS) as string, 18, CSS.muted);
    termText(this, c.right - 8, c.y + 1, 'Sortert etter: Navn', 18, CSS.muted).setOrigin(1, 0);

    termText(this, colName, headY, 'Navn', 20, CSS.keyword);
    termText(this, colTime, headY, 'Endret', 20, CSS.keyword);
    termText(this, colType, headY, 'Type', 20, CSS.keyword);
    termText(this, colSize, headY, 'Størrelse', 20, CSS.keyword);
    g.fillStyle(COLORS.border, 1).fillRect(c.x, this.top - 3, c.width, 1);

    const cursor = this.add.rectangle(c.x + 2, this.top, c.width - 4, this.rowH - 2, COLORS.accent, 0.2).setOrigin(0);
    cursor.setStrokeStyle(1, COLORS.accent, 0.9);
    this.cursor = cursor;

    // Hint: grey out some (never all) of the wrong files.
    const greyed = new Set<number>();
    const wrong = Phaser.Utils.Array.Shuffle(this.files.map((_, i) => i).filter((i) => i !== this.answer));
    const maxGrey = this.level === 1 ? 1 : this.level === 2 ? 2 : 4;
    for (let k = 0; k < maxGrey && k < wrong.length; k++) {
      if (!this.takeHint()) break;
      greyed.add(wrong[k]);
    }

    const textY = Math.floor((this.rowH - 2 - font) / 2);
    this.files.forEach((f, i) => {
      const y = this.top + i * this.rowH;
      const grey = greyed.has(i);
      this.drawFileIcon(g, c.x + 12, y + Math.floor((this.rowH - 16) / 2), grey ? 0x4a4f66 : this.type.color);
      termText(this, colName, y + textY, f.name + this.type.ext, font, grey ? GREY : CSS.string);
      termText(this, colTime, y + textY, fmt(f.time), font, grey ? GREY : CSS.code);
      termText(this, colType, y + textY, this.type.label, font, grey ? GREY : CSS.muted);
      termText(this, colSize + 80, y + textY, f.size, font, grey ? GREY : CSS.muted).setOrigin(1, 0);

      const hit = this.add.rectangle(c.x, y, c.width, this.rowH, 0xffffff, 0).setOrigin(0).setInteractive({ useHandCursor: true });
      hit.on('pointerover', () => {
        if (this.isFinished || this.sel === i) return;
        this.sel = i;
        this.moveCursor();
      });
      hit.on('pointerdown', () => {
        if (this.isFinished) return;
        this.sel = i;
        this.moveCursor();
        this.pick(i);
      });
    });
    this.moveCursor();

    termText(this, c.x + 8, footY, '// Navnet lyver. Åpne filen som FAKTISK er sist endret.', 20, CSS.comment);
    if (greyed.size > 0) {
      this.hintComment(c.right - 8, footY, 'grå filer er gamle', 20).setOrigin(1, 0);
    }

    const kb = this.input.keyboard;
    kb?.on('keydown-UP', () => this.step(-1));
    kb?.on('keydown-DOWN', () => this.step(1));
    kb?.on('keydown-W', () => this.step(-1));
    kb?.on('keydown-S', () => this.step(1));
    kb?.on('keydown-ENTER', () => this.pick(this.sel));
    kb?.on('keydown-SPACE', () => this.pick(this.sel));
  }

  /** 12x16 pixel document icon with a folded corner and a coloured stripe. */
  private drawFileIcon(g: Phaser.GameObjects.Graphics, x: number, y: number, color: number): void {
    g.fillStyle(COLORS.ink, 0.85).fillRect(x, y, 9, 16).fillRect(x + 9, y + 3, 3, 13);
    g.fillStyle(0x1e1e1e, 1).fillRect(x + 9, y, 3, 3);
    g.fillStyle(COLORS.muted, 1).fillRect(x + 9, y + 2, 2, 1).fillRect(x + 9, y, 1, 2);
    g.fillStyle(color, 1).fillRect(x, y + 9, 12, 5);
  }

  private makeFiles(count: number): void {
    const hard = this.level === 3;
    const names = (Phaser.Utils.Array.Shuffle([...(hard ? HARD_NAMES : EASY_NAMES)]) as string[]).slice(0, count);
    names.sort((a, b) => a.localeCompare(b, 'nb'));

    // Build distinct timestamps, newest first.
    const today = Date.UTC(2026, Phaser.Math.Between(0, 11), Phaser.Math.Between(2, 27)) / 60000;
    const times: number[] = [];
    if (this.level === 1) {
      // Clear differences: whole days apart.
      let t = today + Phaser.Math.Between(9 * 60, 15 * 60);
      for (let i = 0; i < count; i++) {
        times.push(t);
        t -= Phaser.Math.Between(1, 3) * DAY + Phaser.Math.Between(-180, 180);
      }
    } else if (this.level === 2) {
      // Same or adjacent days, an hour or two apart.
      let t = today + Phaser.Math.Between(12 * 60, 15 * 60);
      for (let i = 0; i < count; i++) {
        times.push(t);
        t -= Phaser.Math.Between(50, 200);
      }
    } else {
      // Minutes apart on the same morning, plus a decoy from yesterday with a LATER clock time.
      let t = today + Phaser.Math.Between(10 * 60, 11 * 60 + 30);
      for (let i = 0; i < count - 1; i++) {
        times.push(t);
        t -= Phaser.Math.Between(2, 9);
      }
      times.push(today - DAY + Phaser.Math.Between(14 * 60, 15 * 60 + 55));
    }

    // The newest file must not be the one that looks the most final (longest name).
    let longest = 0;
    names.forEach((n, i) => {
      if (n.length > names[longest].length) longest = i;
    });
    const order = Phaser.Utils.Array.Shuffle(names.map((_, i) => i)) as number[];
    if (order[0] === longest) {
      const j = Phaser.Math.Between(1, order.length - 1);
      [order[0], order[j]] = [order[j], order[0]];
    }

    this.files = names.map((name) => ({ name, time: 0, size: `${Phaser.Math.Between(80, 2400)} kB` }));
    order.forEach((fileIdx, rank) => {
      this.files[fileIdx].time = times[rank];
    });
    this.answer = order[0];
  }

  private step(d: number): void {
    if (this.isFinished || this.files.length === 0) return;
    this.sel = (this.sel + d + this.files.length) % this.files.length;
    this.moveCursor();
    Audio.sfx('blip');
  }

  private moveCursor(): void {
    if (this.cursor) this.cursor.y = this.top + this.sel * this.rowH;
  }

  private pick(i: number): void {
    if (this.isFinished) return;
    if (i === this.answer) this.win();
    else this.lose('mistake');
  }

  /** Lost: point out the file that really was the newest. */
  protected revealAnswer(): void {
    const c = this.content;
    const y = this.top + this.answer * this.rowH;
    this.add.rectangle(c.x + 2, y, c.width - 4, this.rowH - 2, COLORS.good, 0.22).setOrigin(0).setStrokeStyle(2, COLORS.good, 1);
    termText(this, this.timeX - 8, y + Math.floor((this.rowH - 2 - 20) / 2), 'nyest >', 20, CSS.good).setOrigin(1, 0);
  }
}
