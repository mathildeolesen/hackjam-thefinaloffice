import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import { SCENES, finishIntro } from '../core/flow';
import { versionFilename } from '../core/GameState';
import { LORE } from '../data/lore';
import { Audio } from '../audio/Audio';
import { THORVALD_PORTRAIT_KEY } from '../art/thorvaldPortrait';
import { COLORS, CSS, framedPanel, pixelText, termText } from '../ui/theme';

const CHAR_MS = 24;

const BOX = { x: 30, y: 356, w: GAME_WIDTH - 60, h: 164 };
const SLIDE = { x: 330, y: 28, w: GAME_WIDTH - 360, h: 310 };

const CONTROLS: [string, string][] = [
  ['WASD / piler', 'Gå'],
  ['E', 'Ta et issue og løs minispillet'],
  ['Space', 'Gjem deg under pulten'],
  ['N', 'Si nei når noen vil prate'],
  ['P / Esc', 'Pause'],
  ['M', 'Lyd av og på'],
];

/** Thorvald's onboarding on day 1: portrait, typewriter dialogue, controls on the last page. */
export class IntroScene extends Phaser.Scene {
  private pages: string[] = [];
  private page = 0;
  private shown = 0;
  private fullText = '';
  private typing = false;
  private done = false;
  private typeTimer: Phaser.Time.TimerEvent | null = null;
  private portrait!: Phaser.GameObjects.Image;
  private dialog!: Phaser.GameObjects.Text;
  private counter!: Phaser.GameObjects.Text;
  private prompt!: Phaser.GameObjects.Text;
  private slideLayer: Phaser.GameObjects.Container | null = null;

  constructor() {
    super(SCENES.intro);
  }

  create(): void {
    this.pages = LORE.thorvald.onboarding.length > 0 ? [...LORE.thorvald.onboarding] : ['Velkommen. Lever den endelige versjonen før 16.'];
    this.page = 0;
    this.shown = 0;
    this.fullText = '';
    this.typing = false;
    this.done = false;
    this.typeTimer = null;
    this.slideLayer = null;

    this.cameras.main.setBackgroundColor(CSS.bg);
    this.cameras.main.fadeIn(300, 0, 0, 0);
    Audio.playMusic('intro');

    this.drawRoom();

    this.portrait = this.add.image(40 + 128, BOX.y - 128 + 4, THORVALD_PORTRAIT_KEY).setDisplaySize(256, 256);
    this.tweens.add({ targets: this.portrait, y: this.portrait.y - 3, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // Dialogue box.
    framedPanel(this, BOX.x, BOX.y, BOX.w, BOX.h, COLORS.panel, COLORS.accent);
    const name = pixelText(this, BOX.x + 20, BOX.y + 14, LORE.thorvald.name.toUpperCase(), 16, CSS.warn);
    termText(this, name.x + name.width + 12, BOX.y + 8, `· ${LORE.thorvald.title}`, 22, CSS.muted);
    this.dialog = termText(this, BOX.x + 20, BOX.y + 40, '', 28, CSS.ink).setWordWrapWidth(BOX.w - 40).setLineSpacing(2);
    this.counter = pixelText(this, BOX.x + 20, BOX.y + BOX.h - 20, '', 8, CSS.muted);
    this.prompt = pixelText(this, BOX.x + BOX.w - 20, BOX.y + BOX.h - 20, 'ENTER >', 8, CSS.accent).setOrigin(1, 0);
    this.time.addEvent({ delay: 420, loop: true, callback: () => this.prompt.setAlpha(this.prompt.alpha > 0.5 ? 0.25 : 1) });

    this.drawScanlines();
    this.showPage(0);

    const kb = this.input.keyboard;
    kb?.on('keydown-ENTER', () => this.advance());
    kb?.on('keydown-SPACE', () => this.advance());
    kb?.on('keydown-ESC', () => this.finish());
    this.input.on('pointerdown', () => this.advance());
  }

  private drawRoom(): void {
    const g = this.add.graphics();
    g.fillStyle(COLORS.wall, 1).fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    // Window with blinds behind Thorvald.
    g.fillStyle(0x10121f, 1).fillRect(36, 40, 264, 230);
    g.fillStyle(0x2c3a5c, 1).fillRect(44, 48, 248, 214);
    for (let y = 52; y < 262; y += 8) g.fillStyle(0x3d4d74, 1).fillRect(44, y, 248, 4);
    g.fillStyle(0x10121f, 1).fillRect(166, 48, 4, 214);
    // Floor strip.
    g.fillStyle(COLORS.floor, 1).fillRect(0, 344, GAME_WIDTH, GAME_HEIGHT - 344);
    // Header.
    pixelText(this, 40, 14, `DAG 1 · 08:00 · ${versionFilename(1)}.zip`, 8, CSS.muted);

    // Projector slide on the wall.
    g.fillStyle(0x07080e, 1).fillRect(SLIDE.x + 6, SLIDE.y + 6, SLIDE.w, SLIDE.h);
    g.fillStyle(0xe9e4d6, 1).fillRect(SLIDE.x, SLIDE.y, SLIDE.w, SLIDE.h);
    g.fillStyle(0x2a2d45, 1).fillRect(SLIDE.x, SLIDE.y, SLIDE.w, 26);
    pixelText(this, SLIDE.x + 10, SLIDE.y + 9, 'ONBOARDING_final_v3_ny.pptx', 8, CSS.ink);
    pixelText(this, SLIDE.x + SLIDE.w - 10, SLIDE.y + 9, '_  X', 8, CSS.muted).setOrigin(1, 0);
  }

  private drawScanlines(): void {
    const g = this.add.graphics().setDepth(1000);
    g.fillStyle(0x000000, 0.12);
    for (let y = 0; y < GAME_HEIGHT; y += 3) g.fillRect(0, y, GAME_WIDTH, 1);
  }

  private buildSlide(): void {
    this.slideLayer?.destroy(true);
    const L = this.add.container(0, 0);
    this.slideLayer = L;
    const x = SLIDE.x + 24;
    let y = SLIDE.y + 44;
    const dark = '#1b1d2e';
    const last = this.page === this.pages.length - 1;

    if (last) {
      L.add(pixelText(this, x, y, 'KONTROLLER', 16, dark));
      y += 34;
      for (const [key, what] of CONTROLS) {
        const kt = pixelText(this, x, y + 4, key, 8, CSS.ink);
        const kb = this.add.rectangle(x - 6, y - 2, kt.width + 12, 20, 0x2a2d45).setOrigin(0);
        L.add([kb, kt]);
        L.add(termText(this, x + 150, y - 4, what, 24, dark));
        y += 30;
      }
      L.add(termText(this, x, y + 6, 'Fyll baren før 16:00. Ikke la den gå tom.', 22, '#b0302f'));
      return;
    }

    L.add(pixelText(this, x, y, 'DAG 1', 24, dark));
    y += 40;
    const bullets = [
      `Leveranse: ${versionFilename(1)}.zip`,
      'Frist: 16:00 (ikke forhandlingsbart)',
      'Status: «nesten ferdig»',
      'Krav: endres fortløpende',
    ];
    for (const b of bullets) {
      L.add(this.add.rectangle(x + 4, y + 11, 8, 8, 0x5a6aa8));
      L.add(termText(this, x + 18, y, b, 24, dark));
      y += 30;
    }
    // Slide progress bar.
    const bw = SLIDE.w - 48;
    const by = SLIDE.y + SLIDE.h - 30;
    const frac = (this.page + 1) / this.pages.length;
    const g = this.add.graphics();
    g.fillStyle(0xc9c1b2, 1).fillRect(x, by, bw, 10);
    g.fillStyle(COLORS.good, 1).fillRect(x, by, Math.round(bw * frac), 10);
    L.add(g);
    L.add(pixelText(this, x + bw, by - 14, `${this.page + 1}/${this.pages.length}`, 8, dark).setOrigin(1, 0));
  }

  private showPage(i: number): void {
    this.page = i;
    this.typeTimer?.remove();
    // Pre-wrap so words don't jump between lines while typing.
    this.dialog.setText(this.pages[i]);
    this.fullText = this.dialog.getWrappedText().join('\n');
    this.dialog.setText('');
    this.shown = 0;
    this.typing = true;
    this.prompt.setVisible(false);
    this.counter.setText(`${i + 1}/${this.pages.length}  ·  ESC: HOPP OVER`);
    this.buildSlide();
    Audio.sfx('talk');
    this.typeTimer = this.time.addEvent({ delay: CHAR_MS, loop: true, callback: () => this.typeChar() });
  }

  private typeChar(): void {
    this.shown += 1;
    if (this.shown >= this.fullText.length) {
      this.completeLine();
      return;
    }
    this.dialog.setText(this.fullText.slice(0, this.shown));
  }

  private completeLine(): void {
    this.typeTimer?.remove();
    this.typeTimer = null;
    this.typing = false;
    this.shown = this.fullText.length;
    this.dialog.setText(this.fullText);
    this.prompt.setVisible(true);
    this.prompt.setText(this.page === this.pages.length - 1 ? 'ENTER: TIL PULTEN >' : 'ENTER >');
  }

  private advance(): void {
    if (this.done) return;
    if (this.typing) {
      this.completeLine();
      return;
    }
    if (this.page + 1 < this.pages.length) {
      Audio.sfx('blip');
      this.showPage(this.page + 1);
    } else {
      this.finish();
    }
  }

  private finish(): void {
    if (this.done) return;
    this.done = true;
    this.typeTimer?.remove();
    Audio.sfx('select');
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => finishIntro());
  }
}
