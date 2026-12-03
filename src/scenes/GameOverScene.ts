import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, difficultyById } from '../config';
import { SCENES, goToMenu, startNewRun } from '../core/flow';
import { state } from '../core/GameState';
import { CHARACTERS } from '../data/characters';
import { LORE, pickLine } from '../data/lore';
import { Audio } from '../audio/Audio';
import { THORVALD_PORTRAIT_KEY } from '../art/thorvaldPortrait';
import { COLORS, CSS, framedPanel, pixelText, termText } from '../ui/theme';

/** Ignore keys for a moment so a held key from the office does not skip the screen. */
const INPUT_DELAY_MS = 700;

/** "DU GJORDE EN DRITTJOBB": reason, run stats, quick restart or back to the menu. */
export class GameOverScene extends Phaser.Scene {
  private ready = false;
  private leaving = false;

  constructor() {
    super(SCENES.gameOver);
  }

  create(): void {
    this.ready = false;
    this.leaving = false;
    const s = state.lastSummary;
    const cx = GAME_WIDTH / 2;

    const cam = this.cameras.main;
    cam.resetFX();
    cam.setBackgroundColor('#0a0508');
    cam.fadeIn(400, 0, 0, 0);
    cam.shake(350, 0.008);

    // Red vignette bars and scanlines.
    const g = this.add.graphics();
    g.fillStyle(0x2a0a10, 1).fillRect(0, 0, GAME_WIDTH, 8).fillRect(0, GAME_HEIGHT - 8, GAME_WIDTH, 8);
    g.fillStyle(0x1a0810, 1);
    for (let y = 0; y < GAME_HEIGHT; y += 6) g.fillRect(0, y, GAME_WIDTH, 2);

    pixelText(this, cx + 4, 44, 'DU GJORDE EN DRITTJOBB', 32, '#4a0f14').setOrigin(0.5, 0);
    const title = pixelText(this, cx, 40, 'DU GJORDE EN DRITTJOBB', 32, CSS.bad).setOrigin(0.5, 0);
    title.setScale(1.6).setAlpha(0);
    this.tweens.add({ targets: title, scale: 1, alpha: 1, duration: 380, ease: 'Back.easeOut' });

    const reasonKey = s?.reason === 'time' ? 'time' : 'empty';
    termText(this, cx, 92, pickLine(LORE.gameOver[reasonKey]), 26, CSS.ink)
      .setOrigin(0.5, 0)
      .setAlign('center')
      .setWordWrapWidth(820);

    // Stats panel.
    const px = 90;
    const py = 168;
    const pw = 520;
    const ph = 260;
    framedPanel(this, px, py, pw, ph, COLORS.panel, COLORS.bad);
    pixelText(this, px + 18, py + 16, 'RAPPORT TIL THORVALD', 8, CSS.bad);

    if (s) {
      const ch = CHARACTERS[s.characterId];
      const diff = difficultyById(s.difficultyId);
      termText(this, px + 18, py + 30, `${ch.name} (${ch.profile.toLowerCase()})  ·  ${diff.name}`, 20, CSS.muted);

      const rows: [string, string, string][] = [
        ['Dag nådd', String(s.dayReached), CSS.ink],
        ['Aldri levert', `${s.lastFilename}.zip`, CSS.warn],
        ['Oppgaver løst', String(s.tasksDone), CSS.ink],
        ['Poeng', String(s.score), CSS.accent],
        ['Rekord', String(s.record), CSS.ink],
      ];
      rows.forEach(([label, value, color], i) => {
        const ry = py + 66 + i * 30;
        termText(this, px + 18, ry, label, 24, CSS.muted);
        const v = termText(this, px + 210, ry, value, 24, color);
        if (i === 1) {
          // Strike through the version that never shipped.
          const strike = this.add.graphics();
          strike.fillStyle(COLORS.bad, 1).fillRect(v.x - 2, v.y + v.height / 2, v.width + 4, 2);
        }
      });

      if (s.newRecord) {
        const rec = pixelText(this, px + pw - 18, py + ph - 30, 'NY REKORD!', 16, CSS.warn).setOrigin(1, 0);
        this.time.addEvent({ delay: 280, loop: true, callback: () => rec.setVisible(!rec.visible) });
        this.tweens.add({ targets: rec, scale: 1.08, duration: 280, yoyo: true, repeat: -1 });
      }
    } else {
      termText(this, px + 18, py + 66, 'Ingen rapport. Thorvald har allerede glemt deg.', 24, CSS.muted);
    }

    // Thorvald, not impressed.
    const tx = 760;
    const ty = py + 112;
    this.add.rectangle(tx, ty, 236, 236, 0x1a0c12).setStrokeStyle(2, COLORS.bad);
    const portrait = this.add.image(tx, ty + 4, THORVALD_PORTRAIT_KEY).setDisplaySize(224, 224);
    this.tweens.add({ targets: portrait, x: tx + 2, duration: 60, yoyo: true, repeat: 5, delay: 400 });
    termText(this, tx, ty + 128, `${LORE.thorvald.name} er ikke imponert.`, 20, CSS.muted).setOrigin(0.5, 0);

    // Buttons.
    const retry = this.button(cx - 150, 470, s ? '[R] PRØV IGJEN' : '[R] MENY', () => this.restart());
    const menu = this.button(cx + 150, 470, '[M] MENY', () => this.toMenu());
    termText(this, cx, 500, 'Samme konsulent, samme nivå, rett på dag 1.', 18, CSS.muted).setOrigin(0.5, 0).setVisible(!!s);
    retry.setAlpha(0.4);
    menu.setAlpha(0.4);

    this.time.delayedCall(INPUT_DELAY_MS, () => {
      this.ready = true;
      retry.setAlpha(1);
      menu.setAlpha(1);
    });

    const kb = this.input.keyboard;
    kb?.on('keydown-R', () => this.restart());
    kb?.on('keydown-ENTER', () => this.restart());
    kb?.on('keydown-M', () => this.toMenu());
    kb?.on('keydown-ESC', () => this.toMenu());
  }

  private button(x: number, y: number, label: string, onClick: () => void): Phaser.GameObjects.Text {
    const t = pixelText(this, x, y, label, 16, CSS.ink).setOrigin(0.5);
    t.setInteractive({ useHandCursor: true })
      .on('pointerover', () => t.setColor(CSS.warn))
      .on('pointerout', () => t.setColor(CSS.ink))
      .on('pointerdown', onClick);
    return t;
  }

  private restart(): void {
    if (!this.ready || this.leaving) return;
    const s = state.lastSummary;
    if (!s) {
      this.toMenu();
      return;
    }
    this.leaving = true;
    Audio.sfx('select');
    startNewRun(s.characterId, s.difficultyId, { skipIntro: true });
  }

  private toMenu(): void {
    if (!this.ready || this.leaving) return;
    this.leaving = true;
    Audio.sfx('select');
    goToMenu();
  }
}
