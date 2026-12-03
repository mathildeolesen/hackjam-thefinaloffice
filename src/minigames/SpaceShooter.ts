import Phaser from 'phaser';
import { BaseMinigame } from './BaseMinigame';
import { COLORS, CSS, termText } from '../ui/theme';
import { Audio } from '../audio/Audio';
import { MINIGAMES } from '../data/minigames';
import { state, versionFilename } from '../core/GameState';

/** Tuning per level. Speeds are px/s for a reference field height of 258 px. */
interface LevelTuning {
  target: number; // bugs to shoot
  lives: number; // bugs allowed to reach the line
  speed: number; // descent speed
  spawnEvery: number; // seconds between spawns
  maxActive: number; // bugs on screen at once
  zigChance: number; // share of zig-zagging bugs
}

const TUNING: Record<1 | 2 | 3, LevelTuning> = {
  1: { target: 8, lives: 3, speed: 52, spawnEvery: 0.6, maxActive: 5, zigChance: 0.15 },
  2: { target: 12, lives: 2, speed: 62, spawnEvery: 0.6, maxActive: 6, zigChance: 0.35 },
  3: { target: 18, lives: 1, speed: 70, spawnEvery: 0.55, maxActive: 7, zigChance: 0.5 },
};

const REF_FIELD_H = 258;
const PX = 3; // pixel size of ship/bug sprites
const SHIP_SPEED = 360;
const BULLET_SPEED = 470;
const FIRE_COOLDOWN = 0.17;
const MAX_BULLETS = 5;
const DANGER_SHARE = 0.32; // lowest part of the field where hinted bugs blink

const BUG_NAMES = [
  'off-by-one',
  'null-ref',
  'race condition',
  'hardkodet passord',
  'glemt console.log',
  'TODO: fiks før prod',
  'utdatert npm-pakke',
  'merge-rot',
  'tidssone-bug',
  'magisk tall',
  'uhåndtert promise',
  'CSS i IE11',
  'feil env-variabel',
  'uendelig løkke',
  'SQL-injeksjon',
  'kopiert fra Stack Overflow',
  'flaky test',
  '"funker på min maskin"',
];

const SHIP_MAP = [
  '.....X.....',
  '....XAX....',
  '....XAX....',
  '...XXXXX...',
  '.X.XXXXX.X.',
  'XXXXXXXXXXX',
  'XXX.XXX.XXX',
  'X...F.F...X',
];

// Top-down beetles (literal software bugs): antennae, head with eyes, a shell
// split down the middle (D) and six legs that alternate between the two frames.
const BUG_MAPS = [
  [
    '.X.......X.',
    '..X.....X..',
    '...XXXXX...',
    'X.XXEXEXX.X',
    '.XXXXXXXXX.',
    'X.XXXDXXX.X',
    '.XXXXDXXXX.',
    'X.XXXDXXX.X',
    '...XXXXX...',
  ],
  [
    '..X.....X..',
    '.X.......X.',
    '...XXXXX...',
    '.XXXEXEXXX.',
    'X.XXXXXXX.X',
    '.XXXXDXXXX.',
    'X.XXXDXXX.X',
    '.XXXXDXXXX.',
    '...XXXXX...',
  ],
];

const BOOM_MAP = [
  'W...Y...W',
  '.W..Y..W.',
  '..WYYYW..',
  '..YYWYY..',
  'YYYWWWYYY',
  '..YYWYY..',
  '..WYYYW..',
  '.W..Y..W.',
  'W...Y...W',
];

const BULLET_MAP = ['X', 'X', 'W', 'W', 'X'];

interface Bug {
  img: Phaser.GameObjects.Image;
  baseX: number;
  y: number;
  vy: number;
  zig: boolean;
  amp: number;
  freq: number;
  phase: number;
  animT: number;
  frame: 0 | 1;
  hintChecked: boolean;
  blinks: boolean;
  name: string;
}

interface Bullet {
  img: Phaser.GameObjects.Image;
  x: number;
  y: number;
}

interface Star {
  r: Phaser.GameObjects.Rectangle;
  vy: number;
}

export class SpaceShooterMinigame extends BaseMinigame {
  protected readonly title = MINIGAMES['space-shooter'].title;
  protected readonly controls = 'A/D eller piltaster: flytt  ·  Space: skyt (hold inne)  ·  Mus: sikt og klikk';

  private tune: LevelTuning = TUNING[1];
  private bugs: Bug[] = [];
  private bullets: Bullet[] = [];
  private stars: Star[] = [];
  private killed = 0;
  private livesLeft = 0;
  private spawnTimer = 0;
  private fireCooldown = 0;
  private elapsed = 0;
  private lastName = '';

  private shipX = 0;
  private shipY = 0;
  private ship!: Phaser.GameObjects.Image;
  private leftHeld = false;
  private rightHeld = false;
  private fireHeld = false;
  private mouseFire = false;
  private mouseTargetX: number | null = null;

  private fieldL = 0;
  private fieldR = 0;
  private fieldTop = 0;
  private lineY = 0;
  private speedScale = 1;

  private goalText!: Phaser.GameObjects.Text;
  private livesGfx!: Phaser.GameObjects.Graphics;
  private livesX = 0;
  private lineGfx!: Phaser.GameObjects.Graphics;
  private lineLabel!: Phaser.GameObjects.Text;
  private lineFlash = 0;
  private hintShown = false;

  constructor() {
    super('mg-space-shooter');
  }

  // ------------------------------------------------------------------ build

  protected build(): void {
    const lvl = this.level;
    this.tune = TUNING[lvl];
    this.bugs = [];
    this.bullets = [];
    this.stars = [];
    this.killed = 0;
    this.livesLeft = this.tune.lives;
    this.spawnTimer = 0.25;
    this.fireCooldown = 0;
    this.elapsed = 0;
    this.lastName = '';
    this.leftHeld = false;
    this.rightHeld = false;
    this.fireHeld = false;
    this.mouseFire = false;
    this.mouseTargetX = null;
    this.lineFlash = 0;
    this.hintShown = false;

    this.makeTextures();

    const c = this.content;
    const hudH = 24;
    const stripH = 22;
    const gutterW = 30;
    this.fieldL = c.x + gutterW + 4;
    this.fieldR = c.right - 4;
    this.fieldTop = c.y + hudH + 2;
    this.lineY = c.bottom - stripH;
    const fieldH = this.lineY - this.fieldTop;
    // Keep the time a bug needs to cross the field the same when the area is shorter.
    this.speedScale = Math.max(0.6, fieldH / REF_FIELD_H);

    // Editor background, tab bar and gutter.
    const g = this.add.graphics();
    g.fillStyle(0x11121c, 1).fillRect(c.x, c.y, c.width, c.height);
    g.fillStyle(0x1e2033, 1).fillRect(c.x, c.y, c.width, hudH);
    g.fillStyle(0x161827, 1).fillRect(c.x, this.fieldTop, gutterW, this.lineY - this.fieldTop);
    g.lineStyle(1, COLORS.border, 0.6).strokeRect(c.x + 0.5, c.y + 0.5, c.width - 1, c.height - 1);
    for (let i = 0, n = 1, y = this.fieldTop + 2; y < this.lineY - 14; i++, n++, y += 18) {
      termText(this, c.x + gutterW - 4, y, String(n), 16, CSS.muted).setOrigin(1, 0).setAlpha(0.35);
    }

    // Starfield (scrolls in tick).
    for (let i = 0; i < 38; i++) {
      const size = Math.random() < 0.2 ? 2 : 1;
      const r = this.add
        .rectangle(
          Phaser.Math.Between(this.fieldL, this.fieldR - 2),
          Phaser.Math.Between(this.fieldTop, this.lineY - 2),
          size,
          size,
          Math.random() < 0.5 ? COLORS.muted : COLORS.keyword,
          size === 2 ? 0.7 : 0.4,
        )
        .setOrigin(0);
      this.stars.push({ r, vy: size === 2 ? 34 : 18 });
    }

    // HUD.
    this.goalText = termText(this, c.x + 10, c.y + 2, '', 20, CSS.string);
    const livesLabel = termText(this, c.right - 10 - this.tune.lives * 16, c.y + 2, 'tåler i prod:', 20, CSS.keyword);
    livesLabel.setOrigin(1, 0);
    this.livesX = c.right - 6 - this.tune.lives * 16;
    this.livesGfx = this.add.graphics();
    this.updateHud();

    // The line the bugs must not reach: the final version.
    const zipName = `${versionFilename(Math.max(2, state.run?.day ?? 2))}.zip`;
    this.lineGfx = this.add.graphics();
    this.lineLabel = termText(this, c.right - 8, this.lineY + 2, `>> ${zipName}`, 18, CSS.good).setOrigin(1, 0);
    this.drawLine();

    // Ship.
    this.shipX = (this.fieldL + this.fieldR) / 2;
    this.shipY = this.lineY - 16;
    this.ship = this.add.image(this.shipX, this.shipY, 'ss-ship').setDepth(5);

    this.setupInput();
  }

  // ------------------------------------------------------------------ textures

  private makeTextures(): void {
    this.pixelTexture('ss-ship', SHIP_MAP, PX, { X: COLORS.accent, A: COLORS.ink, F: COLORS.warn });
    // Texture keys carry a version suffix so a hot reload never reuses an old sprite.
    this.pixelTexture('ss-bug2-n-0', BUG_MAPS[0], PX, { X: COLORS.bad, E: COLORS.ink, D: 0x7a1f24 });
    this.pixelTexture('ss-bug2-n-1', BUG_MAPS[1], PX, { X: COLORS.bad, E: COLORS.ink, D: 0x7a1f24 });
    this.pixelTexture('ss-bug2-z-0', BUG_MAPS[0], PX, { X: COLORS.warn, E: COLORS.bad, D: 0x8a5a12 });
    this.pixelTexture('ss-bug2-z-1', BUG_MAPS[1], PX, { X: COLORS.warn, E: COLORS.bad, D: 0x8a5a12 });
    this.pixelTexture('ss-bullet', BULLET_MAP, 2, { X: COLORS.good, W: COLORS.ink });
    this.pixelTexture('ss-boom', BOOM_MAP, PX, { Y: COLORS.warn, W: COLORS.ink });
  }

  private pixelTexture(key: string, map: string[], px: number, palette: Record<string, number>): void {
    if (this.textures.exists(key)) return;
    const g = this.add.graphics();
    map.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const col = palette[row[x]];
        if (col === undefined) continue;
        g.fillStyle(col, 1).fillRect(x * px, y * px, px, px);
      }
    });
    g.generateTexture(key, map[0].length * px, map.length * px);
    g.destroy();
  }

  // ------------------------------------------------------------------ input

  private setupInput(): void {
    const kb = this.input.keyboard;
    const keyHandlers: Array<[string, () => void]> = [
      ['keydown-LEFT', () => this.setLeft(true)],
      ['keydown-A', () => this.setLeft(true)],
      ['keyup-LEFT', () => (this.leftHeld = false)],
      ['keyup-A', () => (this.leftHeld = false)],
      ['keydown-RIGHT', () => this.setRight(true)],
      ['keydown-D', () => this.setRight(true)],
      ['keyup-RIGHT', () => (this.rightHeld = false)],
      ['keyup-D', () => (this.rightHeld = false)],
      ['keydown-SPACE', () => (this.fireHeld = true)],
      ['keydown-UP', () => (this.fireHeld = true)],
      ['keydown-W', () => (this.fireHeld = true)],
      ['keyup-SPACE', () => (this.fireHeld = false)],
      ['keyup-UP', () => (this.fireHeld = false)],
      ['keyup-W', () => (this.fireHeld = false)],
    ];
    for (const [ev, fn] of keyHandlers) kb?.on(ev, fn);

    const inField = (p: Phaser.Input.Pointer): boolean =>
      p.x >= this.content.x && p.x <= this.content.right && p.y >= this.content.y && p.y <= this.content.bottom;
    const onMove = (p: Phaser.Input.Pointer): void => {
      if (this.isFinished || !inField(p)) return;
      this.mouseTargetX = p.x;
    };
    const onDown = (p: Phaser.Input.Pointer): void => {
      if (this.isFinished || !inField(p)) return;
      this.mouseTargetX = p.x;
      this.mouseFire = true;
    };
    const onUp = (): void => {
      this.mouseFire = false;
    };
    this.input.on('pointermove', onMove);
    this.input.on('pointerdown', onDown);
    this.input.on('pointerup', onUp);
    this.input.on('pointerupoutside', onUp);

    // Avoid stuck keys when the tab loses focus.
    const onBlur = (): void => {
      this.leftHeld = this.rightHeld = this.fireHeld = this.mouseFire = false;
    };
    this.game.events.on(Phaser.Core.Events.BLUR, onBlur);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const [ev, fn] of keyHandlers) this.input.keyboard?.off(ev, fn);
      this.input.off('pointermove', onMove);
      this.input.off('pointerdown', onDown);
      this.input.off('pointerup', onUp);
      this.input.off('pointerupoutside', onUp);
      this.game.events.off(Phaser.Core.Events.BLUR, onBlur);
    });
  }

  private setLeft(v: boolean): void {
    this.leftHeld = v;
    this.mouseTargetX = null;
  }

  private setRight(v: boolean): void {
    this.rightHeld = v;
    this.mouseTargetX = null;
  }

  // ------------------------------------------------------------------ loop

  protected tick(dt: number): void {
    this.elapsed += dt;

    // Stars.
    for (const s of this.stars) {
      s.r.y += s.vy * dt;
      if (s.r.y > this.lineY - 2) {
        s.r.y = this.fieldTop;
        s.r.x = Phaser.Math.Between(this.fieldL, this.fieldR - 2);
      }
    }

    this.moveShip(dt);
    this.handleFire(dt);
    this.moveBullets(dt);
    if (this.isFinished) return;
    this.handleSpawn(dt);
    this.moveBugs(dt);
    if (this.isFinished) return;

    if (this.lineFlash > 0) {
      this.lineFlash = Math.max(0, this.lineFlash - dt);
      this.drawLine();
    }
  }

  private moveShip(dt: number): void {
    const dir = (this.rightHeld ? 1 : 0) - (this.leftHeld ? 1 : 0);
    if (dir !== 0) {
      this.shipX += dir * SHIP_SPEED * dt;
    } else if (this.mouseTargetX !== null) {
      const d = this.mouseTargetX - this.shipX;
      const step = SHIP_SPEED * 1.3 * dt;
      this.shipX += Math.abs(d) <= step ? d : Math.sign(d) * step;
    }
    const half = (SHIP_MAP[0].length * PX) / 2;
    this.shipX = Phaser.Math.Clamp(this.shipX, this.fieldL + half, this.fieldR - half);
    this.ship.x = Math.round(this.shipX);
    this.ship.y = this.shipY + (Math.sin(this.elapsed * 6) > 0 ? 0 : 1);
  }

  private handleFire(dt: number): void {
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (!(this.fireHeld || this.mouseFire) || this.fireCooldown > 0) return;
    if (this.bullets.length >= MAX_BULLETS) return;
    const x = Math.round(this.shipX);
    const y = this.shipY - 14;
    const img = this.add.image(x, y, 'ss-bullet').setDepth(4);
    this.bullets.push({ img, x, y });
    this.fireCooldown = FIRE_COOLDOWN;
    Audio.sfx('shoot');
  }

  private moveBullets(dt: number): void {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.y -= BULLET_SPEED * dt;
      b.img.y = Math.round(b.y);
      if (b.y < this.fieldTop + 4) {
        b.img.destroy();
        this.bullets.splice(i, 1);
        continue;
      }
      for (let j = this.bugs.length - 1; j >= 0; j--) {
        const bug = this.bugs[j];
        if (Math.abs(bug.img.x - b.x) < 17 && Math.abs(bug.y - b.y) < 15) {
          b.img.destroy();
          this.bullets.splice(i, 1);
          this.killBug(j);
          break;
        }
      }
      if (this.isFinished) return;
    }
  }

  private handleSpawn(dt: number): void {
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;
    if (this.bugs.length >= this.tune.maxActive) {
      this.spawnTimer = 0.1;
      return;
    }
    this.spawnTimer = this.tune.spawnEvery * Phaser.Math.FloatBetween(0.75, 1.25);
    this.spawnBug();
  }

  private spawnBug(): void {
    const zig = Math.random() < this.tune.zigChance;
    const amp = zig ? Phaser.Math.Between(28, 54) : 0;
    const half = 17;
    const minX = this.fieldL + half + amp;
    const maxX = this.fieldR - half - amp;
    // Do not stack new bugs right on top of the previous one.
    let baseX = Phaser.Math.Between(minX, maxX);
    const prev = this.bugs[this.bugs.length - 1];
    if (prev && Math.abs(prev.baseX - baseX) < 60) {
      baseX = Phaser.Math.Clamp(baseX + (baseX > (minX + maxX) / 2 ? -120 : 120), minX, maxX);
    }
    const y = this.fieldTop + 4;
    const vy = this.tune.speed * this.speedScale * Phaser.Math.FloatBetween(0.85, 1.15) * (zig ? 0.9 : 1);
    const img = this.add.image(baseX, y, zig ? 'ss-bug2-z-0' : 'ss-bug2-n-0').setDepth(3);
    let name = Phaser.Utils.Array.GetRandom(BUG_NAMES) as string;
    if (name === this.lastName) name = Phaser.Utils.Array.GetRandom(BUG_NAMES) as string;
    this.lastName = name;
    this.bugs.push({
      img,
      baseX,
      y,
      vy,
      zig,
      amp,
      freq: Phaser.Math.FloatBetween(2.2, 3.4),
      phase: Math.random() * Math.PI * 2,
      animT: Math.random() * 0.25,
      frame: 0,
      hintChecked: false,
      blinks: false,
      name,
    });
  }

  private moveBugs(dt: number): void {
    const fieldH = this.lineY - this.fieldTop;
    const dangerY = this.lineY - fieldH * DANGER_SHARE;
    for (let i = this.bugs.length - 1; i >= 0; i--) {
      const bug = this.bugs[i];
      bug.y += bug.vy * dt;
      bug.phase += bug.freq * dt;
      const x = bug.zig ? bug.baseX + Math.sin(bug.phase) * bug.amp : bug.baseX;
      bug.img.setPosition(Math.round(x), Math.round(bug.y));

      bug.animT += dt;
      if (bug.animT >= 0.25) {
        bug.animT = 0;
        bug.frame = bug.frame === 0 ? 1 : 0;
        bug.img.setTexture(`ss-bug2-${bug.zig ? 'z' : 'n'}-${bug.frame}`);
      }

      // Hint: bugs about to slip through blink.
      if (!bug.hintChecked && bug.y >= dangerY) {
        bug.hintChecked = true;
        if (this.takeHint()) {
          bug.blinks = true;
          this.showHintComment();
        }
      }
      if (bug.blinks) bug.img.setAlpha(Math.floor(this.elapsed * 9) % 2 === 0 ? 1 : 0.2);

      if (bug.y + 12 >= this.lineY) {
        this.bugEscaped(i);
        if (this.isFinished) return;
      }
    }
  }

  private showHintComment(): void {
    if (this.hintShown) return;
    this.hintShown = true;
    this.hintComment(this.content.x + 8, this.lineY + 1, 'blinkende bugs er nesten i prod', 18).setDepth(6);
  }

  // ------------------------------------------------------------------ events

  private killBug(index: number): void {
    const bug = this.bugs[index];
    this.bugs.splice(index, 1);
    const x = bug.img.x;
    const y = bug.y;
    bug.img.destroy();
    this.killed++;
    Audio.sfx('explode');

    const boom = this.add.image(x, y, 'ss-boom').setDepth(4).setScale(0.6);
    this.tweens.add({ targets: boom, scale: 1.4, alpha: 0, duration: 260, onComplete: () => boom.destroy() });
    this.floatText(x, y - 14, `fikset: ${bug.name}`, CSS.comment);

    this.updateHud();
    if (this.killed >= this.tune.target) this.win();
  }

  private bugEscaped(index: number): void {
    const bug = this.bugs[index];
    this.bugs.splice(index, 1);
    const x = bug.img.x;
    bug.img.destroy();
    this.livesLeft--;
    this.lineFlash = 0.45;
    this.drawLine();
    this.cameras.main.shake(120, 0.004);
    Audio.sfx('error');
    this.floatText(x, this.lineY - 26, `i prod: ${bug.name}`, CSS.bad);
    this.updateHud();
    if (this.livesLeft <= 0) this.lose('mistake');
  }

  private floatText(x: number, y: number, text: string, color: string): void {
    const t = termText(this, x, y, text, 16, color).setOrigin(0.5).setDepth(6);
    const half = t.width / 2;
    t.x = Phaser.Math.Clamp(x, this.fieldL + half, this.fieldR - half);
    this.tweens.add({ targets: t, y: y - 22, alpha: 0, duration: 700, onComplete: () => t.destroy() });
  }

  // ------------------------------------------------------------------ drawing

  private updateHud(): void {
    const left = Math.max(0, this.tune.target - this.killed);
    this.goalText.setText(`while (bugs > 0) skyt();  // igjen: ${left} av ${this.tune.target}`);

    const g = this.livesGfx;
    g.clear();
    for (let i = 0; i < this.tune.lives; i++) {
      const x = this.livesX + i * 16;
      const y = this.content.y + 6;
      if (i < this.livesLeft) {
        g.fillStyle(COLORS.good, 1).fillRect(x, y, 12, 12);
        g.fillStyle(0x11121c, 1).fillRect(x + 3, y + 3, 6, 2);
      } else {
        g.lineStyle(2, COLORS.bad, 1).strokeRect(x + 1, y + 1, 10, 10);
      }
    }
  }

  private drawLine(): void {
    const g = this.lineGfx;
    g.clear();
    const flash = this.lineFlash > 0 && Math.floor(this.lineFlash * 12) % 2 === 0;
    const col = flash ? COLORS.bad : COLORS.good;
    g.fillStyle(col, flash ? 0.25 : 0.08).fillRect(this.fieldL - 4, this.lineY - 3, this.fieldR - this.fieldL + 4, 3);
    g.fillStyle(col, 1);
    for (let x = this.fieldL - 4; x < this.fieldR; x += 10) g.fillRect(x, this.lineY, 6, 2);
    this.lineLabel.setColor(flash ? CSS.bad : CSS.good);
  }
}
