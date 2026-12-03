import Phaser from 'phaser';
import { DIFFICULTIES, GAME_HEIGHT, GAME_WIDTH, type DifficultyDef } from '../config';
import { SCENES, startNewRun } from '../core/flow';
import { state } from '../core/GameState';
import type { CharacterId, DifficultyId, Tier } from '../core/types';
import { CHARACTERS, CHARACTER_ORDER, TIER_LABEL } from '../data/characters';
import { LORE } from '../data/lore';
import { Audio } from '../audio/Audio';
import { COLORS, CSS, framedPanel, pixelText, termText } from '../ui/theme';

type Step = 'character' | 'difficulty';
type Text = Phaser.GameObjects.Text;

const PREFS_KEY = 'the-final-office.menu';

const TOP = 118;
const CARD_W = 276;
const CARD_H = 350;
const CARD_GAP = 18;
const CARD_X0 = Math.round((GAME_WIDTH - (CARD_W * 3 + CARD_GAP * 2)) / 2);

const TIER_PIPS: Record<Tier, number> = { low: 1, mid: 2, high: 3 };

/** Fun subtitle per difficulty. */
const DIFF_FLAVOR: Record<DifficultyId, string> = {
  easy: 'For deg som tror kunden mener det.',
  normal: 'Kunden har «bare noen små innspill».',
  hard: 'Thorvald har lovet kunden alt. I går.',
};

interface CardView {
  x: number;
  y: number;
  bg: Phaser.GameObjects.Graphics;
  portrait: Phaser.GameObjects.Image;
  tag: Phaser.GameObjects.Container;
}

interface RowView {
  x: number;
  y: number;
  w: number;
  h: number;
  bg: Phaser.GameObjects.Graphics;
  name: Text;
  cursor: Text;
}

interface MenuPrefs {
  character?: string;
  difficulty?: string;
}

function loadPrefs(): MenuPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? (JSON.parse(raw) as MenuPrefs) : {};
  } catch {
    return {};
  }
}

function savePrefs(character: CharacterId, difficulty: DifficultyId): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ character, difficulty }));
  } catch {
    /* ignore */
  }
}

/** Title screen: pick a consultant, then a difficulty, then start the run. */
export class MenuScene extends Phaser.Scene {
  private step: Step = 'character';
  private charIndex = 0;
  private diffIndex = 1;
  private starting = false;
  private layer: Phaser.GameObjects.Container | null = null;
  private about: Phaser.GameObjects.Container | null = null;
  private cards: CardView[] = [];
  private rows: RowView[] = [];
  private stepTitle!: Text;
  private hintText!: Text;
  private muteText!: Text;

  constructor() {
    super(SCENES.menu);
  }

  create(): void {
    this.step = 'character';
    this.starting = false;
    this.layer = null;
    this.about = null;
    this.cards = [];
    this.rows = [];

    const prefs = loadPrefs();
    const ci = CHARACTER_ORDER.indexOf(prefs.character as CharacterId);
    this.charIndex = ci >= 0 ? ci : 0;
    const di = DIFFICULTIES.findIndex((d) => d.id === prefs.difficulty);
    this.diffIndex = di >= 0 ? di : 1;

    this.cameras.main.setBackgroundColor(CSS.bg);
    this.cameras.main.fadeIn(250, 0, 0, 0);
    Audio.playMusic('menu');

    this.drawBackdrop();
    this.drawHeader();
    this.drawFooter();
    this.stepTitle = pixelText(this, GAME_WIDTH / 2, 92, '', 16, CSS.ink).setOrigin(0.5, 0);
    this.buildStep();
    this.drawCrtOverlay();

    this.input.keyboard?.on('keydown', this.onKey, this);
  }

  // ------------------------------------------------------------------ static parts

  private drawBackdrop(): void {
    const g = this.add.graphics();
    // Monitor bezel around the whole screen.
    g.fillStyle(0x07080e, 1).fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    g.fillStyle(0x1a1b2b, 1).fillRoundedRect(2, 2, GAME_WIDTH - 4, GAME_HEIGHT - 4, 16);
    g.fillStyle(COLORS.bg, 1).fillRoundedRect(10, 10, GAME_WIDTH - 20, GAME_HEIGHT - 20, 14);
    g.lineStyle(2, 0x2a2c44, 1).strokeRoundedRect(10, 10, GAME_WIDTH - 20, GAME_HEIGHT - 20, 14);
    // Faint grid on the "screen".
    g.lineStyle(1, 0x161828, 1);
    for (let x = 24; x < GAME_WIDTH - 12; x += 24) g.lineBetween(x, 12, x, GAME_HEIGHT - 12);
    for (let y = 24; y < GAME_HEIGHT - 12; y += 24) g.lineBetween(12, y, GAME_WIDTH - 12, y);
    // Power LED on the bezel.
    g.fillStyle(COLORS.good, 1).fillRect(GAME_WIDTH - 28, GAME_HEIGHT - 7, 6, 3);
  }

  private drawHeader(): void {
    const cx = GAME_WIDTH / 2;
    pixelText(this, cx + 3, 25, 'THE FINAL OFFICE', 32, '#1c4a63').setOrigin(0.5, 0);
    const title = pixelText(this, cx, 22, 'THE FINAL OFFICE', 32, CSS.accent).setOrigin(0.5, 0);
    const cursor = pixelText(this, title.x + title.width / 2 + 6, 22, '_', 32, CSS.accent);
    this.time.addEvent({ delay: 450, loop: true, callback: () => cursor.setVisible(!cursor.visible) });

    termText(this, cx, 60, `${LORE.company.name}  ·  «${LORE.company.tagline}»`, 20, CSS.muted).setOrigin(0.5, 0);

    // Record, top left.
    pixelText(this, 30, 26, 'REKORD', 8, CSS.muted);
    pixelText(this, 30, 40, String(state.record), 16, CSS.warn);

    // The gag: a zip file on the desktop, top right.
    const ix = GAME_WIDTH - 52;
    const iy = 16;
    const g = this.add.graphics();
    g.fillStyle(0xe8e2d2, 1).fillRect(ix, iy, 20, 26);
    g.fillStyle(0x07080e, 1).fillRect(ix + 14, iy, 6, 6);
    g.fillStyle(0xb8b2a2, 1).fillRect(ix + 14, iy, 1, 6).fillRect(ix + 14, iy + 5, 6, 1);
    g.fillStyle(COLORS.warn, 1).fillRect(ix + 2, iy + 14, 16, 6);
    for (let y = iy + 2; y < iy + 14; y += 2) g.fillStyle(0x3a3a4a, 1).fillRect(ix + 8 + ((y / 2) % 2), y, 3, 1);
    g.fillStyle(0x3a3a4a, 1).fillRect(ix + 7, iy + 15, 6, 4);
    termText(this, GAME_WIDTH - 28, iy + 28, 'final_v2_FINAL.zip', 16, CSS.ink).setOrigin(1, 0);
    termText(this, GAME_WIDTH - 28, iy + 42, 'final_v2_FINAL(1).zip', 16, CSS.muted).setOrigin(1, 0).setAlpha(0.6);
  }

  private drawFooter(): void {
    const g = this.add.graphics();
    g.lineStyle(1, COLORS.border, 0.6).lineBetween(28, 476, GAME_WIDTH - 28, 476);
    this.hintText = termText(this, GAME_WIDTH / 2, 480, '', 18, CSS.ink).setOrigin(0.5, 0);
    termText(
      this,
      GAME_WIDTH / 2,
      500,
      'I spillet: WASD/piler gå · E ta issue · Space gjem deg · N si nei · P pause',
      18,
      CSS.muted,
    ).setOrigin(0.5, 0);

    this.muteText = pixelText(this, GAME_WIDTH - 30, 506, '', 8, CSS.muted).setOrigin(1, 0);
    this.muteText.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.toggleMute());
    this.refreshMute();

    const about = pixelText(this, 30, 506, '[O] OM SPILLET', 8, CSS.muted);
    about.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.toggleAbout());
  }

  private drawCrtOverlay(): void {
    const g = this.add.graphics().setDepth(1000);
    g.fillStyle(0x000000, 0.14);
    for (let y = 0; y < GAME_HEIGHT; y += 3) g.fillRect(0, y, GAME_WIDTH, 1);
    const bar = this.add.rectangle(0, -60, GAME_WIDTH, 50, 0xffffff, 0.025).setOrigin(0).setDepth(1001);
    this.tweens.add({ targets: bar, y: GAME_HEIGHT + 10, duration: 5200, repeat: -1, ease: 'Linear' });
  }

  // ------------------------------------------------------------------ steps

  private buildStep(): void {
    if (this.layer) {
      this.tweens.killTweensOf(this.layer.list);
      this.layer.destroy(true);
    }
    this.layer = this.add.container(0, 0);
    this.cards = [];
    this.rows = [];
    if (this.step === 'character') this.buildCharacterStep();
    else this.buildDifficultyStep();
  }

  private buildCharacterStep(): void {
    const layer = this.layer!;
    this.stepTitle.setText('1/2  VELG KONSULENT');
    this.hintText.setText('Piltaster/mus: velg · Enter: bekreft · O: om spillet · M: lyd');

    CHARACTER_ORDER.forEach((id, i) => {
      const def = CHARACTERS[id];
      const lore = LORE.characters[id];
      const x = CARD_X0 + i * (CARD_W + CARD_GAP);
      const y = TOP;
      const cx = x + CARD_W / 2;

      const bg = this.add.graphics();
      layer.add(bg);

      // Portrait in a dark "screen".
      const pg = this.add.graphics();
      pg.fillStyle(0x10111c, 1).fillRect(cx - 74, y + 12, 148, 148);
      pg.fillStyle(0x181a2a, 1);
      for (let yy = y + 14; yy < y + 160; yy += 4) pg.fillRect(cx - 72, yy, 144, 1);
      pg.lineStyle(2, COLORS.border, 1).strokeRect(cx - 74, y + 12, 148, 148);
      const portrait = this.add.image(cx, y + 86, def.portraitKey).setDisplaySize(140, 140);
      layer.add([pg, portrait]);

      layer.add(pixelText(this, x + 14, y + 172, def.name.toUpperCase(), 16, CSS.ink));
      layer.add(termText(this, x + CARD_W - 14, y + 168, def.profile, 20, CSS.accent).setOrigin(1, 0));

      // Attribute bars.
      const stats: [string, Tier][] = [
        ['Fart', def.speed],
        ['IQ', def.iq],
        ['Boldness', def.boldness],
      ];
      const sg = this.add.graphics();
      layer.add(sg);
      stats.forEach(([label, tier], r) => {
        const ry = y + 196 + r * 20;
        layer.add(termText(this, x + 14, ry, label, 18, CSS.muted));
        const pips = TIER_PIPS[tier];
        const color = pips === 3 ? COLORS.good : pips === 2 ? COLORS.warn : COLORS.bad;
        for (let p = 0; p < 3; p++) {
          sg.fillStyle(p < pips ? color : 0x2a2d45, 1).fillRect(x + 96 + p * 36, ry + 5, 32, 9);
          if (p < pips) sg.fillStyle(0xffffff, 0.25).fillRect(x + 96 + p * 36, ry + 5, 32, 2);
        }
        layer.add(termText(this, x + 210, ry, TIER_LABEL[tier], 18, CSS.ink));
      });

      // Quote anchored to the bottom, bio fills the space between.
      const quote = termText(this, x + 14, y + CARD_H - 10, `«${lore.quote}»`, 18, CSS.warn)
        .setWordWrapWidth(CARD_W - 28)
        .setOrigin(0, 1);
      const bioY = y + 260;
      const bio = termText(this, x + 14, bioY, lore.bio, 18, CSS.ink).setWordWrapWidth(CARD_W - 28);
      const room = quote.y - quote.height - 4 - bioY;
      // Shrink the bio until all of it fits; clip only as a last resort.
      for (let size = 18; size > 14 && bio.height > room; size--) bio.setFontSize(size - 1);
      bio.setLineSpacing(bio.height > room ? -2 : 0);
      const lineH = Math.max(1, bio.height / Math.max(1, bio.getWrappedText().length));
      bio.setMaxLines(Math.max(1, Math.floor(room / lineH)));
      layer.add([quote, bio]);

      // "Velg" tag on the top edge of the selected card.
      const tagText = pixelText(this, 0, 0, 'VELG', 8, CSS.bg).setOrigin(0.5);
      const tagBg = this.add.rectangle(0, 0, tagText.width + 12, 14, COLORS.accent);
      const tag = this.add.container(cx, y, [tagBg, tagText]);
      layer.add(tag);

      const zone = this.add.zone(x, y, CARD_W, CARD_H).setOrigin(0).setInteractive({ useHandCursor: true });
      zone.on('pointerover', () => this.selectCharacter(i));
      zone.on('pointerdown', () => {
        this.selectCharacter(i);
        this.deferConfirm();
      });
      layer.add(zone);

      this.cards.push({ x, y, bg, portrait, tag });
    });
    this.refreshCards();
  }

  private buildDifficultyStep(): void {
    const layer = this.layer!;
    this.stepTitle.setText('2/2  VELG VANSKELIGHETSGRAD');
    this.hintText.setText('Piltaster/mus: velg · Enter: start · Esc: tilbake · M: lyd');

    // Left: the chosen consultant.
    const id = CHARACTER_ORDER[this.charIndex];
    const def = CHARACTERS[id];
    const lx = CARD_X0;
    const lw = 220;
    const lcx = lx + lw / 2;
    layer.add(framedPanel(this, lx, TOP, lw, CARD_H, COLORS.panel, COLORS.border));
    const pg = this.add.graphics();
    pg.fillStyle(0x10111c, 1).fillRect(lcx - 74, TOP + 12, 148, 148);
    pg.lineStyle(2, COLORS.border, 1).strokeRect(lcx - 74, TOP + 12, 148, 148);
    layer.add(pg);
    layer.add(this.add.image(lcx, TOP + 86, def.portraitKey).setDisplaySize(140, 140));
    layer.add(pixelText(this, lcx, TOP + 172, def.name.toUpperCase(), 16, CSS.ink).setOrigin(0.5, 0));
    layer.add(termText(this, lcx, TOP + 194, def.profile, 20, CSS.accent).setOrigin(0.5, 0));
    const stats = `Fart: ${TIER_LABEL[def.speed]}\nIQ: ${TIER_LABEL[def.iq]}\nBoldness: ${TIER_LABEL[def.boldness]}`;
    layer.add(termText(this, lcx, TOP + 222, stats, 18, CSS.muted).setOrigin(0.5, 0).setAlign('center'));
    const back = pixelText(this, lcx, TOP + CARD_H - 24, '< TILBAKE', 8, CSS.muted).setOrigin(0.5, 0);
    back
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => back.setColor(CSS.ink))
      .on('pointerout', () => back.setColor(CSS.muted))
      .on('pointerdown', () => this.time.delayedCall(0, () => this.back()));
    layer.add(back);

    // Centre: the difficulties.
    const cx0 = lx + lw + 16;
    const cw = 380;
    const rowH = 100;
    DIFFICULTIES.forEach((d, i) => {
      const ry = TOP + i * (rowH + 8);
      const bg = this.add.graphics();
      layer.add(bg);
      const cursor = pixelText(this, cx0 + 10, ry + 14, '>', 16, CSS.accent);
      const name = pixelText(this, cx0 + 30, ry + 14, d.name.toUpperCase(), 16, CSS.ink);
      if (name.width > cw - 38) name.setFontSize(8).setY(ry + 18);
      layer.add([cursor, name]);
      layer.add(termText(this, cx0 + 34, ry + 38, DIFF_FLAVOR[d.id], 18, CSS.warn));
      layer.add(termText(this, cx0 + 34, ry + 62, this.diffExplanation(d), 18, CSS.muted));

      // Danger pips.
      const pg2 = this.add.graphics();
      for (let p = 0; p < 3; p++) {
        pg2.fillStyle(p <= i ? COLORS.bad : 0x2a2d45, 1).fillRect(cx0 + cw - 50 + p * 12, ry + 70, 8, 8);
      }
      layer.add(pg2);

      const zone = this.add.zone(cx0, ry, cw, rowH).setOrigin(0).setInteractive({ useHandCursor: true });
      zone.on('pointerover', () => this.selectDifficulty(i));
      zone.on('pointerdown', () => {
        this.selectDifficulty(i);
        this.deferConfirm();
      });
      layer.add(zone);
      this.rows.push({ x: cx0, y: ry, w: cw, h: rowH, bg, name, cursor });
    });
    layer.add(
      termText(this, cx0 + cw / 2, TOP + 3 * (rowH + 8) + 2, 'Høyere nivå: baren tømmes raskere, og flere oppgaver er nivå 3.', 16, CSS.muted).setOrigin(
        0.5,
        0,
      ),
    );

    // Right: "Om spillet".
    const ax = cx0 + cw + 16;
    const aw = GAME_WIDTH - CARD_X0 - ax;
    layer.add(framedPanel(this, ax, TOP, aw, CARD_H, COLORS.panel, COLORS.border));
    layer.add(pixelText(this, ax + 12, TOP + 12, 'OM SPILLET', 8, CSS.accent));
    let size = 18;
    let body: Text | null = null;
    while (size >= 16) {
      body?.destroy();
      body = termText(this, ax + 12, TOP + 30, LORE.premise.join('\n\n'), size, CSS.ink).setWordWrapWidth(aw - 24);
      if (body.height <= CARD_H - 40) break;
      size -= 1;
    }
    if (body) {
      body.setMaxLines(Math.floor((CARD_H - 40) / (body.height / Math.max(1, body.getWrappedText().length))));
      layer.add(body);
    }

    this.refreshRows();
  }

  private diffExplanation(d: DifficultyDef): string {
    const perMinute = Math.round(d.drainPerSecond * 60 * 100);
    const lvl3 = Math.round(d.levelWeights[2] * 100);
    return `Baren lekker ${perMinute} %/min · ${lvl3} % nivå 3`;
  }

  // ------------------------------------------------------------------ selection

  private refreshCards(): void {
    this.cards.forEach((c, i) => {
      const sel = i === this.charIndex;
      c.bg.clear();
      c.bg.fillStyle(sel ? COLORS.panelLight : COLORS.panel, 1).fillRect(c.x, c.y, CARD_W, CARD_H);
      if (sel) {
        c.bg.lineStyle(3, COLORS.accent, 1).strokeRect(c.x + 1, c.y + 1, CARD_W - 2, CARD_H - 2);
        c.bg.fillStyle(COLORS.accent, 0.12).fillRect(c.x + 3, c.y + 3, CARD_W - 6, 4);
      } else {
        c.bg.lineStyle(2, COLORS.border, 1).strokeRect(c.x + 1, c.y + 1, CARD_W - 2, CARD_H - 2);
      }
      c.portrait.setAlpha(sel ? 1 : 0.55);
      c.tag.setVisible(sel);
    });
  }

  private refreshRows(): void {
    this.rows.forEach((r, i) => {
      const sel = i === this.diffIndex;
      r.bg.clear();
      r.bg.fillStyle(sel ? COLORS.panelLight : COLORS.panel, 1).fillRect(r.x, r.y, r.w, r.h);
      r.bg.lineStyle(sel ? 3 : 2, sel ? COLORS.accent : COLORS.border, 1).strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
      r.cursor.setVisible(sel);
      r.name.setColor(sel ? CSS.accent : CSS.ink);
    });
  }

  private selectCharacter(i: number): void {
    if (this.starting || this.about) return;
    const n = CHARACTER_ORDER.length;
    const next = ((i % n) + n) % n;
    if (next === this.charIndex) return;
    this.charIndex = next;
    Audio.sfx('blip');
    this.refreshCards();
  }

  private selectDifficulty(i: number): void {
    if (this.starting || this.about) return;
    const n = DIFFICULTIES.length;
    const next = ((i % n) + n) % n;
    if (next === this.diffIndex) return;
    this.diffIndex = next;
    Audio.sfx('blip');
    this.refreshRows();
  }

  private confirm(): void {
    if (this.starting || this.about) return;
    Audio.sfx('select');
    if (this.step === 'character') {
      this.step = 'difficulty';
      this.buildStep();
      return;
    }
    const characterId = CHARACTER_ORDER[this.charIndex];
    const difficultyId = DIFFICULTIES[this.diffIndex].id;
    savePrefs(characterId, difficultyId);
    this.starting = true;
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => startNewRun(characterId, difficultyId));
  }

  /** Pointer handlers run inside the layer that confirm() rebuilds, so defer one tick. */
  private deferConfirm(): void {
    this.time.delayedCall(0, () => this.confirm());
  }

  private back(): void {
    if (this.starting) return;
    if (this.about) {
      this.toggleAbout();
      return;
    }
    if (this.step === 'difficulty') {
      Audio.sfx('blip');
      this.step = 'character';
      this.buildStep();
    }
  }

  // ------------------------------------------------------------------ extras

  private toggleMute(): void {
    Audio.toggleMute();
    this.refreshMute();
  }

  private refreshMute(): void {
    this.muteText.setText(`[M] LYD: ${Audio.isMuted() ? 'AV' : 'PÅ'}`);
  }

  private toggleAbout(): void {
    if (this.starting) return;
    if (this.about) {
      this.about.destroy(true);
      this.about = null;
      Audio.sfx('blip');
      return;
    }
    Audio.sfx('select');
    const w = 600;
    const h = 330;
    const x = (GAME_WIDTH - w) / 2;
    const y = (GAME_HEIGHT - h) / 2;
    const shade = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.7).setOrigin(0).setInteractive();
    shade.on('pointerdown', () => this.toggleAbout());
    const panel = framedPanel(this, x, y, w, h, COLORS.panel, COLORS.accent);
    const title = pixelText(this, x + 20, y + 18, 'OM SPILLET', 16, CSS.accent);
    const body = termText(this, x + 20, y + 50, LORE.premise.join('\n\n'), 22, CSS.ink).setWordWrapWidth(w - 40);
    if (body.height > h - 90) body.setFontSize(18);
    const close = termText(this, x + w / 2, y + h - 30, 'Enter / Esc / O: lukk', 18, CSS.muted).setOrigin(0.5, 0);
    this.about = this.add.container(0, 0, [shade, panel, title, body, close]).setDepth(500);
  }

  private onKey(ev: KeyboardEvent): void {
    if (this.starting) return;
    const code = ev.code;
    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }
    if (this.about) {
      if (code === 'Escape' || code === 'Enter' || code === 'NumpadEnter' || code === 'KeyO' || code === 'Space') this.toggleAbout();
      return;
    }
    switch (code) {
      case 'KeyO':
        this.toggleAbout();
        return;
      case 'Escape':
      case 'Backspace':
        this.back();
        return;
      case 'Enter':
      case 'NumpadEnter':
      case 'Space':
        this.confirm();
        return;
    }
    const left = code === 'ArrowLeft' || code === 'KeyA';
    const right = code === 'ArrowRight' || code === 'KeyD';
    const up = code === 'ArrowUp' || code === 'KeyW';
    const down = code === 'ArrowDown' || code === 'KeyS';
    if (this.step === 'character') {
      if (left || up) this.selectCharacter(this.charIndex - 1);
      else if (right || down) this.selectCharacter(this.charIndex + 1);
    } else {
      if (left || up) this.selectDifficulty(this.diffIndex - 1);
      else if (right || down) this.selectDifficulty(this.diffIndex + 1);
    }
  }
}
