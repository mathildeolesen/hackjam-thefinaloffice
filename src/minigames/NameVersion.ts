import Phaser from 'phaser';
import { BaseMinigame } from './BaseMinigame';
import { Audio } from '../audio/Audio';
import { COLORS, CSS, framedPanel, termText } from '../ui/theme';

const MAX_CELL = 28;
const EXTS = ['.docx', '.zip', '.pptx', '.xlsx', '.pdf', '.sql'];
const FOLDERS = ['Leveranse', 'Prosjekt_Alfa', 'Ny mappe (7)', 'Kunde_ASA', 'Til_Thorvald', 'IKKE_SLETT'];
const QUOTES = [
  'Thorvald: "Kall den noe helt entydig. Og ikke final_v2."',
  'Thorvald: "Kunden må se at dette er den ENDELIGE versjonen."',
  'Thorvald: "Bare én liten endring til, så er den final."',
  'Thorvald: "Lagre den før Teams krasjer igjen."',
  'Kollega: "Har du sett at det ligger tre final-filer der?"',
];

function pick<T>(arr: readonly T[]): T {
  return arr[Phaser.Math.Between(0, arr.length - 1)];
}

/** Random filename for the given level. Max 22 characters so it fits the field. */
function makeName(level: number): { name: string; older: string[] } {
  const v = Phaser.Math.Between(2, 9);
  const m = Phaser.Math.Between(2, 9);
  const prev = v - 1;
  const older = [`final_v${prev}`, `final_v${prev}_FINAL`, `final_v${prev}_FINAL_ekte`];
  let name: string;
  if (level === 1) {
    name = pick([`final_v${v}`, `final${v}`, `v${v}_final`, `ferdig_v${v}`, `final_v${v}.1`]);
  } else if (level === 2) {
    name = pick([`final_v${v}_FINAL`, `final_v${v}_ferdig`, `FINAL_final_v${v}`, `final_v${v}_OK_${m}`, `final_v${v}_LEVERT`]);
  } else {
    name = pick([
      `final_v${v}_FINAL_ekte_${m}`,
      `final_v${v}_FINAL_${m}_ekte`,
      `final_v${v}.${m}_FINAL_ekte`,
      `final_v${v}_FINAL_siste_${m}`,
      `final_v${v}_ekte_FINAL_${m}`,
      `FINAL_v${v}_ekte_ekte_${m}`,
    ]);
  }
  return { name, older };
}

export class NameVersionMinigame extends BaseMinigame {
  protected readonly title = 'Lagre som ...';
  protected readonly controls = 'Tastatur: skriv filnavnet (a-z, 0-9, _ .)  ·  Feil tast: -1 s';

  private target = '';
  private pos = 0;
  private cellW = MAX_CELL;
  private cells: Phaser.GameObjects.Text[] = [];
  private cursor: Phaser.GameObjects.Rectangle | null = null;
  private hintBox: Phaser.GameObjects.Rectangle | null = null;
  private hinted = false;
  private keyHandler: ((e: KeyboardEvent) => void) | null = null;
  private blink = 0;

  constructor() {
    super('mg-name-version');
  }

  protected build(): void {
    // Reset all state: the scene object is reused between launches.
    this.pos = 0;
    this.cells = [];
    this.cursor = null;
    this.hintBox = null;
    this.hinted = false;
    this.blink = 0;
    this.keyHandler = null;

    const { name, older } = makeName(this.level);
    this.target = name;
    const ext = pick(EXTS);
    const c = this.content;
    const folder = pick(FOLDERS);

    // Dialog header.
    termText(this, c.x, c.y, `Lagre som  >  C:\\Users\\konsulent\\${folder}\\`, 22, CSS.muted);
    termText(this, c.x, c.y + 24, `// ${pick(QUOTES)}`, 20, CSS.comment);

    // Existing files in the folder (the satire).
    const list = older.map((o) => o + ext).join('   ');
    termText(this, c.x, c.y + 50, 'Finnes fra før:', 20, CSS.keyword);
    termText(this, c.x + 130, c.y + 51, list, 18, CSS.string).setAlpha(0.75);

    // Filename field.
    const boxY = c.y + 100;
    const boxH = 70;
    termText(this, c.x, boxY - 24, 'Filnavn:', 22, CSS.keyword);
    framedPanel(this, c.x, boxY, c.width, boxH, COLORS.bg, COLORS.accent);

    const extSize = 34;
    const extW = ext.length * extSize * 0.5 + 12;
    const avail = c.width - 40 - extW;
    this.cellW = Math.max(18, Math.min(MAX_CELL, Math.floor(avail / name.length)));
    const fontSize = Math.min(48, Math.round(this.cellW * 1.7));
    const startX = c.x + 20;
    const cy = boxY + boxH / 2;

    this.cursor = this.add.rectangle(startX, cy, this.cellW - 2, fontSize * 0.95, COLORS.accent, 0.25).setOrigin(0, 0.5);
    for (let i = 0; i < name.length; i++) {
      const t = termText(this, startX + i * this.cellW + this.cellW / 2, cy, name[i], fontSize, CSS.muted).setOrigin(0.5);
      this.cells.push(t);
    }
    termText(this, startX + name.length * this.cellW + 6, cy, ext, extSize, CSS.string).setOrigin(0, 0.5).setAlpha(0.6);

    // Dialog buttons and fine print.
    const by = boxY + boxH + 12;
    termText(this, c.x, by, 'Filtype: Alle filer (*.*)', 20, CSS.muted);
    termText(this, c.x + c.width, by, '[ Lagre ]   [ Avbryt ]', 20, CSS.code).setOrigin(1, 0);
    termText(this, c.x, by + 24, '// Store/små bokstaver er det samme. Skrivefeil er det ikke.', 18, CSS.comment);

    this.positionCursor();
    this.showHint();

    const handler = (e: KeyboardEvent) => this.onKey(e);
    this.keyHandler = handler;
    this.input.keyboard?.on('keydown', handler);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.off('keydown', handler);
      this.keyHandler = null;
    });
  }

  protected tick(dt: number): void {
    this.blink += dt;
    this.cursor?.setAlpha(Math.floor(this.blink * 3) % 2 === 0 ? 1 : 0.45);
  }

  private positionCursor(): void {
    const cell = this.cells[this.pos];
    if (cell && this.cursor) this.cursor.x = cell.x - this.cellW / 2 + 1;
  }

  /** Hint: the next character to type lights up. */
  private showHint(): void {
    this.hintBox?.destroy();
    this.hintBox = null;
    this.hinted = false;
    const cell = this.cells[this.pos];
    if (!cell || !this.takeHint()) return;
    this.hinted = true;
    this.hintBox = this.add
      .rectangle(cell.x, cell.y, this.cellW - 2, cell.height * 0.95, COLORS.warn, 0.3);
    cell.setDepth(1); // letter above the highlight
    cell.setColor(CSS.warn);
  }

  private onKey(e: KeyboardEvent): void {
    if (this.isFinished || e.repeat) return;
    const k = e.key;
    if (!k || k.length !== 1 || !/[a-z0-9_.]/i.test(k)) return;
    const cell = this.cells[this.pos];
    const want = this.target[this.pos];
    if (!cell || want === undefined) return;

    if (k.toLowerCase() === want.toLowerCase()) {
      Audio.sfx('blip');
      this.hintBox?.destroy();
      this.hintBox = null;
      this.tweens.killTweensOf(cell);
      cell.setColor(CSS.good).setScale(1);
      this.pos++;
      if (this.pos >= this.target.length) {
        this.cursor?.setVisible(false);
        this.win();
        return;
      }
      this.positionCursor();
      this.showHint();
    } else {
      Audio.sfx('error');
      this.timeLeft -= 1;
      cell.setColor(CSS.bad);
      this.cursor?.setFillStyle(COLORS.bad, 0.35);
      this.tweens.killTweensOf(cell);
      cell.setScale(1);
      this.tweens.add({ targets: cell, scale: 1.25, duration: 70, yoyo: true });
      this.cameras.main.shake(90, 0.003);
      this.time.delayedCall(240, () => {
        if (this.isFinished) return;
        this.cursor?.setFillStyle(COLORS.accent, 0.25);
        if (this.cells[this.pos] === cell) cell.setColor(this.hinted ? CSS.warn : CSS.muted);
      });
    }
  }
}
