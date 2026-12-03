import Phaser from 'phaser';
import { BaseMinigame } from './BaseMinigame';
import { COLORS, CSS, termText } from '../ui/theme';
import { Audio } from '../audio/Audio';

const NAME_POOL = [
  'test_final_er_final',
  'test_v2_bygger',
  'test_kunden_er_fornoyd',
  'test_final_v2_ekte',
  'test_thorvald_godkjenner',
  'test_ingen_nye_krav',
  'test_deploy_fredag',
  'test_fungerer_lokalt',
  'test_scope_er_last',
  'test_ferdig_kl_16',
  'test_ingen_todo_igjen',
  'test_pa_min_maskin',
  'test_mock_er_ekte',
  'test_slett_ikke_prod',
  'test_regex_leser_seg',
  'test_commit_melding',
  'test_kaffe_er_klar',
  'test_ikke_hardkodet',
  'test_estimat_holder',
  'test_ingen_merge_konflikt',
  'test_final_FINAL_bygger',
  'test_moten_er_korte',
];

const SPEC_FILES = [
  'final.spec.ts',
  'final_v2.spec.ts',
  'final_v2_FINAL.spec.ts',
  'final_v2_FINAL_ekte.spec.ts',
  'final_v3_IKKE_RØR.spec.ts',
];

interface TestCell {
  red: boolean;
  fuse: number;
  x: number;
  y: number;
  label: Phaser.GameObjects.Text;
  labelRed: boolean;
}

interface LevelCfg {
  count: number;
  fuse: number;
  fixes: number;
  /** Seconds between spawns (randomised ±15 %). */
  gap: number;
  /** Chance that a spawn turns two tests red at once. */
  double: number;
}

const CFG: Record<number, LevelCfg> = {
  1: { count: 6, fuse: 2.6, fixes: 6, gap: 0.85, double: 0 },
  2: { count: 9, fuse: 2.1, fixes: 10, gap: 0.95, double: 0 },
  3: { count: 12, fuse: 1.6, fixes: 15, gap: 1.0, double: 0.3 },
};

const COLS = 3;
const GAP_X = 10;
const GAP_Y = 6;
const BLINK_LEAD = 0.8;
const FIRST_SPAWN = 0.7;

export class FixTestsMinigame extends BaseMinigame {
  protected readonly title = 'FIKS TESTENE';
  protected readonly controls = 'Tall 1-9 / mus: fiks rød test  ·  Ikke rør grønne (-1 s)';

  private cfg: LevelCfg = CFG[1];
  private cells: TestCell[] = [];
  private gfx: Phaser.GameObjects.Graphics | null = null;
  private status: Phaser.GameObjects.Text | null = null;
  private counter: Phaser.GameObjects.Text | null = null;
  private footer: Phaser.GameObjects.Text | null = null;
  private specFile = '';
  private cellW = 0;
  private cellH = 0;
  private fixed = 0;
  private spawned = 0;
  private nextIn = 0;
  private pending: number[] = [];
  private hinted: number[] = [];
  private hintShown = false;
  private flashes: { idx: number; t: number; ok: boolean }[] = [];
  private clock = 0;

  constructor() {
    super('mg-fix-tests');
  }

  protected build(): void {
    this.cfg = CFG[this.level] ?? CFG[1];
    this.cells = [];
    this.fixed = 0;
    this.spawned = 0;
    this.pending = [];
    this.hinted = [];
    this.hintShown = false;
    this.flashes = [];
    this.clock = 0;
    this.nextIn = FIRST_SPAWN;
    this.specFile = Phaser.Utils.Array.GetRandom(SPEC_FILES);

    const c = this.content;
    const cfg = this.cfg;

    // Top line: the test command + progress counter.
    this.status = termText(this, c.x, c.y - 2, '', 22, CSS.keyword);
    this.counter = termText(this, c.right, c.y - 2, '', 22, CSS.string).setOrigin(1, 0);

    // Bottom line: test runner comment (or the hint).
    this.footer = termText(this, c.x, c.bottom - 20, '', 20, CSS.comment);

    // Grid.
    const rows = Math.ceil(cfg.count / COLS);
    const top = c.y + 26;
    const availH = c.height - 26 - 24;
    this.cellW = Math.floor((c.width - GAP_X * (COLS - 1)) / COLS);
    this.cellH = Math.min(64, Math.floor((availH - GAP_Y * (rows - 1)) / rows));
    const gridH = rows * this.cellH + (rows - 1) * GAP_Y;
    const gridTop = top + Math.max(0, Math.floor((availH - gridH) / 2));

    this.gfx = this.add.graphics();
    const names = Phaser.Utils.Array.Shuffle([...NAME_POOL]).slice(0, cfg.count);
    const nameX = 34;
    const nameMaxW = this.cellW - nameX - 24;
    for (let i = 0; i < cfg.count; i++) {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const x = c.x + col * (this.cellW + GAP_X);
      const y = gridTop + row * (this.cellH + GAP_Y);
      const labelY = y + Math.max(2, Math.floor((this.cellH - 12) / 2) - 11);
      const label = termText(this, x + nameX, labelY, names[i], 20, CSS.code);
      this.fitText(label, nameMaxW);
      if (i < 9) {
        termText(this, x + 8, labelY, `${i + 1}`, 20, CSS.keyword);
      } else {
        termText(this, x + 8, labelY, '·', 20, CSS.muted);
      }
      this.cells.push({ red: false, fuse: 0, x, y, label, labelRed: false });
      const zone = this.add.zone(x, y, this.cellW, this.cellH).setOrigin(0).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => this.press(i));
    }

    // Scene-level keyboard plugin: its listeners are cleared when the scene shuts down.
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
      if (/^[1-9]$/.test(e.key)) this.press(parseInt(e.key, 10) - 1);
    });

    this.refreshStatus();
    this.setFooter();
    this.draw();
  }

  /** Shrink the font (20 → 16) and finally truncate so the name fits its cell. */
  private fitText(t: Phaser.GameObjects.Text, maxW: number): void {
    if (t.width <= maxW) return;
    t.setFontSize(16);
    if (t.width <= maxW) return;
    let s = t.text;
    while (s.length > 6 && t.width > maxW) {
      s = s.slice(0, -1);
      t.setText(`${s}…`);
    }
  }

  private refreshStatus(): void {
    this.status?.setText(`$ npm test ${this.specFile}`);
    this.counter?.setText(`fikset ${this.fixed}/${this.cfg.fixes}`);
  }

  private setFooter(): void {
    if (!this.footer || this.hintShown) return;
    const red = this.cells.filter((cell) => cell.red).length;
    this.footer.setColor(red > 0 ? CSS.bad : CSS.comment);
    this.footer.setText(red > 0 ? `// ${red} test${red > 1 ? 'er' : ''} feiler – fiks før bygget ryker!` : '// alle tester grønne ... foreløpig');
  }

  private press(i: number): void {
    if (this.isFinished) return;
    const cell = this.cells[i];
    if (!cell) return;
    if (cell.red) {
      cell.red = false;
      this.fixed++;
      this.flashes = this.flashes.filter((f) => f.idx !== i);
      this.flashes.push({ idx: i, t: 0.25, ok: true });
      Audio.sfx('blip');
      this.refreshStatus();
      this.setFooter();
      this.draw();
      if (this.fixed >= this.cfg.fixes) this.win();
    } else {
      // "Fixing" a passing test: you broke something else. Small penalty.
      this.timeLeft = Math.max(0.05, this.timeLeft - 1);
      this.flashes = this.flashes.filter((f) => f.idx !== i);
      this.flashes.push({ idx: i, t: 0.3, ok: false });
      Audio.sfx('error');
    }
  }

  /** Pick which test(s) go red next, so the hint can blink them ahead of time. */
  private chooseNext(): void {
    const free: number[] = [];
    this.cells.forEach((cell, i) => {
      if (!cell.red && !this.flashes.some((f) => f.idx === i && f.ok)) free.push(i);
    });
    if (free.length === 0) {
      this.cells.forEach((cell, i) => {
        if (!cell.red) free.push(i);
      });
    }
    const remaining = this.cfg.fixes - this.spawned;
    let n = 1;
    if (remaining >= 2 && this.spawned > 0 && Math.random() < this.cfg.double) n = 2;
    n = Math.min(n, free.length);
    this.pending = Phaser.Utils.Array.Shuffle(free).slice(0, n);
    this.hinted = [];
    for (const idx of this.pending) {
      if (!this.takeHint()) break;
      this.hinted.push(idx);
    }
    if (this.hinted.length > 0 && !this.hintShown && this.footer) {
      this.hintShown = true;
      this.footer.destroy();
      this.footer = this.hintComment(this.content.x, this.content.bottom - 20, 'gul blink = neste test som ryker', 20);
    }
  }

  protected tick(dt: number): void {
    this.clock += dt;

    // Fuses.
    for (const cell of this.cells) {
      if (!cell.red) continue;
      cell.fuse -= dt;
      if (cell.fuse <= 0) {
        cell.fuse = 0;
        this.status?.setText(`$ npm test ${this.specFile}  BUILD FAILED`).setColor(CSS.bad);
        this.draw();
        this.lose('mistake');
        return;
      }
    }

    // Spawning.
    if (this.spawned < this.cfg.fixes) {
      if (this.pending.length === 0) this.chooseNext();
      this.nextIn -= dt;
      if (this.nextIn <= 0) {
        if (this.pending.length > 0) {
          for (const i of this.pending) {
            this.cells[i].red = true;
            this.cells[i].fuse = this.cfg.fuse;
            this.spawned++;
          }
          Audio.sfx('tick');
          this.pending = [];
          this.hinted = [];
          this.nextIn = this.cfg.gap * (0.85 + Math.random() * 0.3);
          this.setFooter();
        } else {
          this.nextIn = 0.1;
        }
      }
    }

    for (const f of this.flashes) f.t -= dt;
    this.flashes = this.flashes.filter((f) => f.t > 0);
    this.draw();
  }

  private draw(): void {
    const g = this.gfx;
    if (!g) return;
    g.clear();
    const blinkFast = Math.floor(this.clock * 12) % 2 === 0;
    const blinkHint = Math.floor(this.clock * 8) % 2 === 0;
    const hintOn = this.hinted.length > 0 && this.nextIn <= BLINK_LEAD;
    const w = this.cellW;
    const h = this.cellH;

    this.cells.forEach((cell, i) => {
      const { x, y } = cell;
      const flash = this.flashes.find((f) => f.idx === i);
      let fill = 0x16261c;
      let border: number = COLORS.good;
      if (cell.red) {
        const urgent = cell.fuse < this.cfg.fuse * 0.35;
        fill = urgent && blinkFast ? 0x8a2a2e : 0x4a1c20;
        border = COLORS.bad;
      } else if (flash?.ok) {
        fill = 0x2f6a3a;
        border = COLORS.good;
      } else if (flash && !flash.ok) {
        fill = 0x4a3a18;
        border = COLORS.warn;
      } else if (hintOn && this.hinted.includes(i) && blinkHint) {
        fill = 0x4a4020;
        border = COLORS.warn;
      }
      g.fillStyle(fill, 1).fillRect(x, y, w, h);
      g.lineStyle(2, border, 1).strokeRect(x + 1, y + 1, w - 2, h - 2);
      // Gutter like a code editor.
      g.fillStyle(0x000000, 0.25).fillRect(x + 2, y + 2, 24, h - 4);

      if (cell.labelRed !== cell.red) {
        cell.labelRed = cell.red;
        cell.label.setColor(cell.red ? CSS.bad : CSS.code);
      }

      // Pixel icon on the right: check mark or exclamation.
      const ix = x + w - 18;
      const iy = y + Math.max(4, Math.floor((h - 12) / 2) - 8);
      if (cell.red) {
        g.fillStyle(COLORS.bad, 1).fillRect(ix + 4, iy, 4, 10).fillRect(ix + 4, iy + 13, 4, 4);
      } else {
        g.fillStyle(COLORS.good, 1)
          .fillRect(ix, iy + 8, 4, 4)
          .fillRect(ix + 4, iy + 12, 4, 4)
          .fillRect(ix + 8, iy + 8, 4, 4)
          .fillRect(ix + 12, iy + 4, 4, 4);
      }

      // Fuse bar along the bottom of the cell.
      const bx = x + 30;
      const bh = h >= 50 ? 6 : 4;
      const by = y + h - bh - 6;
      const bw = w - 38;
      g.fillStyle(0x000000, 0.5).fillRect(bx, by, bw, bh);
      if (cell.red) {
        const f = Math.max(0, cell.fuse / this.cfg.fuse);
        g.fillStyle(f < 0.35 ? COLORS.bad : COLORS.warn, 1).fillRect(bx, by, Math.floor(bw * f), bh);
      } else {
        g.fillStyle(COLORS.good, 0.35).fillRect(bx, by, bw, bh);
      }
    });
  }
}
