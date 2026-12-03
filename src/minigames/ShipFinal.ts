import Phaser from 'phaser';
import { BaseMinigame } from './BaseMinigame';
import { COLORS, CSS, termText, pixelText } from '../ui/theme';
import { Audio } from '../audio/Audio';

const TEST_POOL = [
  'test_login_works',
  'test_final_is_final',
  'test_thorvald_wont_change_it',
  'test_no_new_requirements',
  'test_dark_mode_everywhere',
  'test_pdf_export',
  'test_works_on_my_machine',
  'test_v2_FINAL_ekte',
  'test_deadline_is_16_00',
  'test_no_todo_left',
  'test_budget_not_exceeded',
  'test_logo_bigger_ok',
  'test_zip_is_not_corrupt',
  'test_nobody_touched_main',
  'test_excel_export_again',
  'test_flaky_since_2019',
  'test_customer_approved',
  'test_comic_sans_removed',
];

const VERSIONS = ['final', 'final_v2', 'final_v2_FINAL', 'final_v2_FINAL_ekte', 'final_v3_FINAL_NY'];

/** Length of the all-green window, in seconds. */
const WINDOW_BY_LEVEL: Record<number, number> = { 1: 1.0, 2: 0.7, 3: 0.45 };
/** Number of tests in the pipeline. */
const TESTS_BY_LEVEL: Record<number, number> = { 1: 4, 2: 6, 3: 8 };
/** Flicker interval range (min, extra random) per level. */
const FLIP_BY_LEVEL: Record<number, [number, number]> = { 1: [0.25, 0.4], 2: [0.18, 0.32], 3: [0.12, 0.25] };

const BTN_RED = 0x8a2a2e;
const BTN_GREEN = 0x2a8a3a;

export class ShipFinalMinigame extends BaseMinigame {
  protected readonly title = 'Lever final-versjonen';
  protected readonly controls = 'Mellomrom/Enter: LEVER  ·  Mus: klikk knappen  ·  Vent til ALT er grønt!';

  private count = 0;
  private states: boolean[] = [];
  private nextFlip: number[] = [];
  private dots: Phaser.GameObjects.Rectangle[] = [];
  private marks: Phaser.GameObjects.Text[] = [];
  private btnBg: Phaser.GameObjects.Rectangle | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private flash: Phaser.GameObjects.Rectangle | null = null;
  private elapsed = 0;
  private windowStart = 0;
  private windowEnd = 0;
  private windowLen = 1;
  private maxGap = 3;
  private showHint = false;
  private inWindow = false;
  private pressed = false;

  constructor() {
    super('mg-ship-final');
  }

  protected build(): void {
    const c = this.content;
    this.count = TESTS_BY_LEVEL[this.level] ?? 6;
    this.states = [];
    this.nextFlip = [];
    this.dots = [];
    this.marks = [];
    this.btnBg = null;
    this.statusText = null;
    this.hintText = null;
    this.flash = null;
    this.elapsed = 0;
    this.inWindow = false;
    this.pressed = false;
    this.showHint = false;
    this.windowLen = WINDOW_BY_LEVEL[this.level] ?? 1;

    const names = Phaser.Utils.Array.Shuffle([...TEST_POOL]).slice(0, this.count);
    const version = Phaser.Utils.Array.GetRandom(VERSIONS) as string;
    const buildNo = Phaser.Math.Between(1337, 9999);

    // Editor-style background.
    this.add.rectangle(c.x, c.y, c.width, c.height, 0x11121c, 1).setOrigin(0);
    this.flash = this.add.rectangle(c.x, c.y, c.width, c.height, COLORS.good, 0).setOrigin(0);

    // Command line.
    const cmd1 = termText(this, c.x + 6, c.y + 2, '$ ', 20, CSS.muted);
    const cmd2 = termText(this, cmd1.x + cmd1.width, c.y + 2, 'ci run ', 20, CSS.keyword);
    termText(this, cmd2.x + cmd2.width, c.y + 2, `--pipeline "${version}"`, 20, CSS.string);
    termText(this, c.right - 6, c.y + 2, `# build #${buildNo}`, 20, CSS.comment).setOrigin(1, 0);

    // Test list: two columns.
    const rows = Math.ceil(this.count / 2);
    const colW = c.width / 2;
    const rowH = 26;
    const top = c.y + 28;
    for (let i = 0; i < this.count; i++) {
      const col = Math.floor(i / rows);
      const row = i % rows;
      const x = c.x + 4 + col * colW;
      const y = top + row * rowH;
      this.add.rectangle(x, y, colW - 12, rowH - 4, 0x000000, 0.3).setOrigin(0);
      this.dots.push(this.add.rectangle(x + 6, y + 5, 12, 12, COLORS.bad).setOrigin(0));
      this.marks.push(termText(this, x + 24, y + 1, 'FAIL', 20, CSS.bad));
      termText(this, x + 66, y + 1, names[i], 20, CSS.code);
      this.states.push(Math.random() < 0.5);
      this.nextFlip.push(Math.random() * 0.3);
    }
    this.forceNotAllGreen();
    this.refreshTests();

    const listBottom = top + rows * rowH;
    this.statusText = termText(this, c.centerX, listBottom + 4, '', 22, CSS.warn).setOrigin(0.5, 0);

    // Hint line (countdown to the next green window).
    const hintY = listBottom + 26;

    // The big button, anchored to the bottom of the content area.
    const btnTop = hintY + 24;
    const bh = Math.max(36, Math.min(60, c.bottom - btnTop - 4));
    const by = c.bottom - bh - 2;
    const bw = 520;
    this.btnBg = this.add.rectangle(c.centerX - bw / 2, by, bw, bh, BTN_RED).setOrigin(0);
    this.btnBg.setStrokeStyle(3, COLORS.ink);
    pixelText(this, c.centerX, by + bh / 2, `LEVER ${version}.zip`, 16, CSS.ink).setOrigin(0.5);
    this.btnBg.setInteractive({ useHandCursor: true });
    this.btnBg.on('pointerdown', () => this.press());

    this.input.keyboard?.on('keydown-SPACE', () => this.press());
    this.input.keyboard?.on('keydown-ENTER', () => this.press());

    // Schedule windows so that at least three fit in the time limit.
    const first = 1.0 + Math.random() * 0.8;
    this.maxGap = Math.max(0.9, (this.timeLeft - first - 3 * this.windowLen - 0.5) / 2);
    this.scheduleWindow(first);

    if (this.showHint) this.hintText = this.hintComment(c.x + 6, hintY, '', 20);
    this.updateStatus();
  }

  private scheduleWindow(startAt: number): void {
    this.windowStart = startAt;
    this.windowEnd = startAt + this.windowLen;
    // 'one' = countdown for the first window only, 'all' = every window.
    this.showHint = this.takeHint();
    this.hintText?.setVisible(this.showHint);
  }

  private forceNotAllGreen(): void {
    if (this.states.every((s) => s)) this.states[Phaser.Math.Between(0, this.count - 1)] = false;
  }

  private refreshTests(): void {
    for (let i = 0; i < this.count; i++) {
      const ok = this.states[i];
      this.dots[i].fillColor = ok ? COLORS.good : COLORS.bad;
      this.marks[i].setText(ok ? 'PASS' : 'FAIL').setColor(ok ? CSS.good : CSS.bad);
    }
  }

  private updateStatus(): void {
    if (!this.statusText) return;
    if (this.inWindow) {
      this.statusText.setText('ALT GRØNT! LEVER NÅ!').setColor(CSS.good);
    } else {
      const failing = this.states.filter((s) => !s).length;
      this.statusText.setText(`${failing}/${this.count} tester feiler ... ikke lever ennå`).setColor(CSS.warn);
    }
  }

  private press(): void {
    if (this.isFinished || this.pressed) return;
    this.pressed = true;
    if (this.inWindow) {
      this.btnBg?.setFillStyle(BTN_GREEN);
      this.statusText?.setText('Levert! Til og med testene var enige.').setColor(CSS.good);
      this.win();
    } else {
      Audio.sfx('error');
      this.btnBg?.setFillStyle(COLORS.bad);
      this.statusText?.setText('Du leverte med røde tester!').setColor(CSS.bad);
      this.lose('mistake');
    }
  }

  protected tick(dt: number): void {
    if (this.isFinished) return;
    this.elapsed += dt;

    const wasIn = this.inWindow;
    this.inWindow = this.elapsed >= this.windowStart && this.elapsed < this.windowEnd;

    if (this.inWindow) {
      if (!wasIn) {
        for (let i = 0; i < this.count; i++) this.states[i] = true;
        this.refreshTests();
        this.btnBg?.setFillStyle(BTN_GREEN);
        this.flash?.setAlpha(0.12);
        this.updateStatus();
        Audio.sfx('blip');
      }
    } else {
      if (wasIn) {
        // Window closed: someone pushed to main again. Back to flickering.
        this.btnBg?.setFillStyle(BTN_RED);
        this.flash?.setAlpha(0);
        const gap = Math.min(this.maxGap, 1.4 + Math.random() * 1.6);
        this.scheduleWindow(this.elapsed + gap);
        for (let i = 0; i < this.count; i++) this.nextFlip[i] = Math.random() * 0.2;
        this.states[Phaser.Math.Between(0, this.count - 1)] = false;
        this.refreshTests();
      }
      const [minFlip, extraFlip] = FLIP_BY_LEVEL[this.level] ?? [0.2, 0.3];
      let changed = false;
      for (let i = 0; i < this.count; i++) {
        this.nextFlip[i] -= dt;
        if (this.nextFlip[i] <= 0) {
          this.states[i] = !this.states[i];
          this.nextFlip[i] = minFlip + Math.random() * extraFlip;
          changed = true;
        }
      }
      if (changed) {
        // Never all green by accident outside a window.
        this.forceNotAllGreen();
        this.refreshTests();
      }
      this.updateStatus();
    }

    if (this.hintText && this.showHint) {
      const left = this.windowStart - this.elapsed;
      this.hintText.setText(
        left > 0 ? `// hint: neste grønne vindu om ${left.toFixed(1)} s` : '// hint: NÅ!',
      );
    }
  }
}
