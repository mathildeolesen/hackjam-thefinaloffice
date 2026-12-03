import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../../config';
import { state } from '../../core/GameState';
import { Audio } from '../../audio/Audio';
import { COLORS, CSS, framedPanel, pixelText, termText } from '../theme';
import { HUD_DEPTH } from './hudUtil';

const QUIPS = [
  'Thorvald tror du sitter i et møte.',
  'Bygget er satt på vent. Det er ikke du.',
  'Klokka står. Det gjør ikke kravene.',
  'Pause er ikke et estimat. Det er en livsstil.',
  'Ingen issues kan nå deg her. Foreløpig.',
  'Husk å lagre som final_v2_FINAL_ekte_pause.',
];

/** Dimmed "PAUSE" screen. Purely visual: not interactive, so it never eats clicks. */
export class PauseOverlay {
  private readonly root: Phaser.GameObjects.Container;
  private readonly sound: Phaser.GameObjects.Text;
  private readonly quip: Phaser.GameObjects.Text;
  private readonly title: Phaser.GameObjects.Text;
  private time = 0;

  constructor(scene: Phaser.Scene) {
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    const dim = scene.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.62).setOrigin(0);
    const pw = 560;
    const ph = 200;
    const panel = framedPanel(scene, cx - pw / 2, cy - ph / 2, pw, ph, COLORS.panel, COLORS.accent);
    this.title = pixelText(scene, cx, cy - 62, 'PAUSE', 32, CSS.accent).setOrigin(0.5);
    this.quip = termText(scene, cx, cy - 18, '', 24, CSS.muted).setOrigin(0.5);
    this.sound = termText(scene, cx, cy + 14, '', 22, CSS.ink).setOrigin(0.5);
    const help = pixelText(scene, cx, cy + 58, 'P: fortsett · M: lyd · Q: avslutt til menyen', 8, CSS.warn).setOrigin(0.5);
    this.root = scene.add.container(0, 0, [dim, panel, this.title, this.quip, this.sound, help]).setDepth(HUD_DEPTH.pause).setVisible(false);
  }

  get visible(): boolean {
    return this.root.visible;
  }

  show(): void {
    this.quip.setText(QUIPS[Math.floor(Math.random() * QUIPS.length)]);
    this.time = 0;
    this.root.setVisible(true);
    this.refresh();
  }

  hide(): void {
    this.root.setVisible(false);
  }

  refresh(): void {
    const day = state.day;
    const where = day ? `${day.filename}.zip · ${Math.round(day.progress * 100)}% · ${state.clockText()}` : '';
    this.sound.setText(`${where}${where ? '   ' : ''}Lyd: ${Audio.isMuted() ? 'av' : 'på'}`);
  }

  update(dt: number): void {
    if (!this.root.visible) return;
    this.time += dt;
    this.title.setAlpha(Math.floor(this.time * 2) % 2 === 0 ? 1 : 0.6);
    this.refresh();
  }
}
