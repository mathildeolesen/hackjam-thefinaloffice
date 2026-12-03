import Phaser from 'phaser';
import { COLORS, CSS, framedPanel, pixelText, termText } from '../ui/theme';
import { Audio } from '../audio/Audio';

export interface ThorvaldTwistOptions {
  scene: Phaser.Scene;
  /** Strip at the bottom of the minigame panel reserved for the twist UI. */
  area: Phaser.Geom.Rectangle;
  /** Ask the minigame to perform one correct step (ChatGPT writes code). */
  onAutoStep: () => void;
  /** Thorvald saw the player use ChatGPT: the minigame is lost. */
  onCaught: () => void;
}

type Phase = 'away' | 'warn' | 'facing';

// Tuned so ChatGPT gets only one or two steps per safe window: the player has to
// release SPACE at least once in most games instead of holding it to the end.
const STEP_MS = 700;
const WARN_MS = 450;
const AWAY_MIN = 900;
const AWAY_MAX = 2000;
const FACING_MIN = 1000;
const FACING_MAX = 2000;
/** Characters per second ChatGPT "types" in the pill. */
const TYPE_CPS = 38;
/** Max characters of the typed line that fit inside the pill. */
const TYPE_COLS = 38;

const SNIPPETS = [
  "const versjon = 'final_v2_FINAL';",
  '// TODO: be Thorvald om mer tid',
  'if (Date.now() > FIRE) panic();',
  "git commit -m 'final fix (ekte)'",
  "return svar ?? 'final_v3';",
  '// generert av KI, ikke si det til noen',
  'catch (e) { /* det går bra */ }',
  "deploy('final_v2_FINAL_ekte');",
];

const AWAY_LINES = ['Thorvald: i Excel', 'Thorvald: på Teams', 'Thorvald: leser mail', 'Thorvald: i lunsj'];

const SKIN = 0xe8b48a;
const SKIN_ANGRY = 0xff7a5c;
// Colours from thorvald.png: brown swept hair, dark glasses, moustache, blue blazer.
const HAIR = 0x9a5a2e;
const HAIR_LIGHT = 0xb8743e;
const GLASSES = 0x1a1a24;
const SUIT = 0x3a5590;
const SUIT_DARK = 0x2a3f70;
const DESK = 0x6b4a33;
const DESK_DARK = 0x3d291d;
const CHAIR = 0x15161f;

/**
 * The Thorvald twist: the player can hold SPACE to let ChatGPT write code
 * (calls onAutoStep at a steady pace) but must release before Thorvald turns.
 * Everything is driven from update(deltaMs) so pausing the scene pauses it.
 */
export class ThorvaldTwist {
  private readonly opts: ThorvaldTwistOptions;
  private destroyed = false;
  private caught = false;
  private key: Phaser.Input.Keyboard.Key | null = null;
  private objs: Phaser.GameObjects.GameObject[] = [];

  private phase: Phase = 'away';
  private phaseLeft = 0;
  private stepAcc = 0;
  private animMs = 0;
  private held = false;

  private typedChars = 0;
  private snippetIdx = 0;

  private btn!: Phaser.GameObjects.Graphics;
  private btnLabel!: Phaser.GameObjects.Text;
  private typing!: Phaser.GameObjects.Text;
  private boss!: Phaser.GameObjects.Graphics;
  private status!: Phaser.GameObjects.Text;
  private question!: Phaser.GameObjects.Text;
  private btnBounds = { x: 0, y: 0, w: 0, h: 0 };
  private bossX = 0;
  private bossTop = 0;
  private bossBottom = 0;
  private drawnBossKey = '';
  private drawnBtnKey = '';

  constructor(opts: ThorvaldTwistOptions) {
    this.opts = opts;
    const { scene, area } = opts;

    this.phase = 'away';
    this.phaseLeft = Phaser.Math.Between(AWAY_MIN, AWAY_MAX);
    this.snippetIdx = Phaser.Math.Between(0, SNIPPETS.length - 1);

    this.objs.push(framedPanel(scene, area.x, area.y, area.width, area.height, COLORS.bg, COLORS.border));

    // --- ChatGPT pill (left) ---
    const bx = area.x + 8;
    const by = area.y + 6;
    const bw = Math.min(390, Math.floor(area.width * 0.52));
    const bh = area.height - 12;
    this.btnBounds = { x: bx, y: by, w: bw, h: bh };
    this.btn = scene.add.graphics();
    this.objs.push(this.btn);

    const tx = bx + 40;
    this.btnLabel = pixelText(scene, tx, by + 10, 'ChatGPT', 8, CSS.good);
    const hint = pixelText(scene, tx + 64, by + 10, 'HOLD SPACE: la ChatGPT skrive', 8, CSS.muted);
    this.typing = termText(scene, tx, by + 24, '', 16, CSS.code);
    this.objs.push(this.btnLabel, hint, this.typing);

    // --- Thorvald at his desk (right) ---
    this.bossX = area.right - 96;
    this.bossTop = area.y + 4;
    this.bossBottom = area.bottom - 4;
    this.boss = scene.add.graphics();
    this.question = pixelText(scene, this.bossX - 34, this.bossTop + 2, '?', 16, CSS.warn).setVisible(false);
    // Status line sits between the pill and Thorvald's desk.
    const statusX = bx + bw + 12;
    this.status = pixelText(scene, statusX, area.centerY, '', 8, CSS.muted).setOrigin(0, 0.5);
    this.objs.push(this.boss, this.question, this.status);

    this.setAwayStatus();
    this.drawButton();
    this.drawBoss();

    if (scene.input.keyboard) {
      this.key = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    }
  }

  update(deltaMs: number): void {
    if (this.destroyed || this.caught) return;
    const dt = Math.max(0, Math.min(deltaMs, 100));
    this.animMs += dt;
    this.held = !!this.key && this.key.isDown;

    this.advancePhase(dt);

    // Caught red-handed: SPACE held while Thorvald looks straight at us.
    if (this.held && this.phase === 'facing') {
      this.caught = true;
      this.status.setText('TATT!').setColor(CSS.bad);
      this.typing.setText('');
      this.drawBoss();
      this.opts.onCaught();
      return;
    }

    if (this.held) {
      this.stepAcc += dt;
      this.typedChars += (dt / 1000) * TYPE_CPS;
      while (this.stepAcc >= STEP_MS) {
        this.stepAcc -= STEP_MS;
        Audio.sfx('blip');
        this.opts.onAutoStep();
        // The step may have finished the minigame, which destroys us.
        if (this.destroyed || this.caught) return;
      }
    } else {
      this.stepAcc = 0;
    }

    this.updateTyping();
    this.updateStatusFlash();
    this.drawButton();
    this.drawBoss();
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.key) {
      try {
        this.opts.scene.input.keyboard?.removeKey(this.key, true);
      } catch {
        /* scene already torn down */
      }
      this.key = null;
    }
    for (const o of this.objs) o.destroy();
    this.objs = [];
  }

  // ---------------------------------------------------------------------------

  private advancePhase(dt: number): void {
    this.phaseLeft -= dt;
    if (this.phaseLeft > 0) return;
    if (this.phase === 'away') {
      this.phase = 'warn';
      this.phaseLeft = WARN_MS;
      this.question.setVisible(true);
      this.status.setText('Hm?').setColor(CSS.warn);
      Audio.sfx('tick');
    } else if (this.phase === 'warn') {
      this.phase = 'facing';
      this.phaseLeft = Phaser.Math.Between(FACING_MIN, FACING_MAX);
      this.question.setVisible(false);
      this.status.setText('Thorvald ser!').setColor(CSS.bad);
    } else {
      this.phase = 'away';
      this.phaseLeft = Phaser.Math.Between(AWAY_MIN, AWAY_MAX);
      this.question.setVisible(false);
      this.setAwayStatus();
    }
  }

  private setAwayStatus(): void {
    this.status.setText(AWAY_LINES[Phaser.Math.Between(0, AWAY_LINES.length - 1)]).setColor(CSS.muted);
  }

  private updateStatusFlash(): void {
    if (this.phase === 'facing') {
      this.status.setVisible(Math.floor(this.animMs / 160) % 2 === 0);
    } else {
      this.status.setVisible(true);
    }
  }

  private updateTyping(): void {
    if (!this.held) {
      this.btnLabel.setText('ChatGPT').setColor(CSS.good);
      this.typing.setText(this.phase === 'facing' ? '> ikke nå...' : '> klar til å "hjelpe"');
      this.typing.setColor(this.phase === 'facing' ? CSS.bad : CSS.muted);
      return;
    }
    const line = SNIPPETS[this.snippetIdx];
    // Pause a little at the end of each line before starting the next.
    if (this.typedChars > line.length + 8) {
      this.typedChars = 0;
      this.snippetIdx = (this.snippetIdx + 1) % SNIPPETS.length;
    }
    const cur = SNIPPETS[this.snippetIdx];
    const n = Math.min(cur.length, Math.floor(this.typedChars));
    let shown = cur.slice(0, n);
    if (shown.length > TYPE_COLS - 3) shown = shown.slice(shown.length - (TYPE_COLS - 3));
    const cursor = Math.floor(this.animMs / 250) % 2 === 0 ? '█' : ' ';
    this.btnLabel.setText('ChatGPT').setColor(CSS.ink);
    this.typing.setText(`> ${shown}${cursor}`).setColor(CSS.good);
  }

  private drawButton(): void {
    const danger = this.phase === 'facing';
    const pulse = Math.floor(this.animMs / 120) % 4;
    const key = `${this.held}:${danger}:${this.held ? pulse : 0}`;
    if (key === this.drawnBtnKey) return;
    this.drawnBtnKey = key;

    const { x, y, w, h } = this.btnBounds;
    const g = this.btn;
    g.clear();
    const fill = this.held ? 0x173a24 : COLORS.panelLight;
    const edge = this.held ? COLORS.good : danger ? COLORS.bad : COLORS.border;
    // Pill: rectangle with stepped pixel corners.
    g.fillStyle(edge, 1);
    g.fillRect(x + 4, y, w - 8, h);
    g.fillRect(x + 2, y + 2, w - 4, h - 4);
    g.fillRect(x, y + 4, w, h - 8);
    g.fillStyle(fill, 1);
    g.fillRect(x + 4, y + 2, w - 8, h - 4);
    g.fillRect(x + 2, y + 4, w - 4, h - 8);

    // Pixel "ChatGPT" knot logo.
    const lx = x + 10;
    const ly = y + Math.floor(h / 2) - 11;
    const c = this.held ? COLORS.good : COLORS.ink;
    g.fillStyle(c, 1);
    g.fillRect(lx + 6, ly, 10, 4);
    g.fillRect(lx + 6, ly + 18, 10, 4);
    g.fillRect(lx, ly + 6, 4, 10);
    g.fillRect(lx + 18, ly + 6, 4, 10);
    g.fillRect(lx + 2, ly + 2, 4, 4);
    g.fillRect(lx + 16, ly + 2, 4, 4);
    g.fillRect(lx + 2, ly + 16, 4, 4);
    g.fillRect(lx + 16, ly + 16, 4, 4);
    g.fillStyle(fill, 1).fillRect(lx + 8, ly + 8, 6, 6);
    if (this.held) {
      // Spinning dot around the logo while generating.
      const pts = [
        [lx + 9, ly + 6],
        [lx + 12, ly + 9],
        [lx + 9, ly + 12],
        [lx + 6, ly + 9],
      ];
      const [px, py] = pts[pulse];
      g.fillStyle(COLORS.good, 1).fillRect(px, py, 4, 4);
    }
  }

  private drawBoss(): void {
    const facing = this.phase === 'facing';
    const warn = this.phase === 'warn';
    const shake = warn ? (Math.floor(this.animMs / 50) % 2 === 0 ? 2 : -2) : 0;
    const steam = facing ? Math.floor(this.animMs / 200) % 2 : 0;
    const key = `${this.phase}:${shake}:${steam}:${this.caught}`;
    if (key === this.drawnBossKey) return;
    this.drawnBossKey = key;

    const g = this.boss;
    g.clear();
    const cx = this.bossX + shake;
    const top = this.bossTop;
    const bottom = this.bossBottom;
    const deskY = top + 40;
    this.question.setX(this.bossX - 36 + shake);

    // Wall stripe behind him (office vibe).
    g.fillStyle(COLORS.wall, 1).fillRect(this.bossX - 64, top, 156, deskY - top);
    // Whiteboard with "final_v?" scribble.
    g.fillStyle(0xd8dce6, 1).fillRect(this.bossX + 34, top + 4, 50, 22);
    g.fillStyle(COLORS.bad, 1).fillRect(this.bossX + 38, top + 9, 22, 2).fillRect(this.bossX + 38, top + 15, 34, 2);
    g.fillStyle(COLORS.keyword, 1).fillRect(this.bossX + 38, top + 20, 14, 2);

    // Body.
    const suit = SUIT;
    g.fillStyle(suit, 1).fillRect(cx - 18, top + 24, 36, 18);
    g.fillStyle(SUIT_DARK, 1).fillRect(cx - 18, top + 24, 4, 18).fillRect(cx + 14, top + 24, 4, 18);

    const headX = cx - 11;
    const headY = top + 3;
    if (this.phase === 'away') {
      // Back of the head: full swept-back hair.
      g.fillStyle(SKIN, 1).fillRect(headX - 2, headY + 9, 2, 6).fillRect(headX + 22, headY + 9, 2, 6); // ears
      g.fillStyle(HAIR, 1).fillRect(headX, headY + 2, 22, 19);
      g.fillStyle(HAIR, 1).fillRect(headX + 2, headY, 18, 2);
      g.fillStyle(HAIR_LIGHT, 1).fillRect(headX + 4, headY + 3, 12, 2).fillRect(headX + 6, headY + 7, 10, 1);
      g.fillStyle(GLASSES, 1).fillRect(headX - 2, headY + 9, 2, 1).fillRect(headX + 22, headY + 9, 2, 1); // glasses arms
      g.fillStyle(SKIN, 1).fillRect(cx - 4, headY + 21, 8, 2); // neck
      // Chair back in front of him.
      g.fillStyle(CHAIR, 1).fillRect(cx - 14, top + 28, 28, 14);
      g.fillStyle(0x2a2c3a, 1).fillRect(cx - 12, top + 30, 24, 2);
    } else if (warn) {
      // Profile: head turning towards the player.
      g.fillStyle(SKIN, 1).fillRect(headX, headY + 2, 22, 19);
      g.fillStyle(SKIN, 1).fillRect(headX - 3, headY + 10, 3, 4); // nose
      g.fillStyle(HAIR, 1).fillRect(headX, headY - 2, 22, 6).fillRect(headX + 12, headY + 2, 10, 12);
      g.fillStyle(HAIR_LIGHT, 1).fillRect(headX + 2, headY - 2, 12, 2);
      g.fillStyle(SKIN, 1).fillRect(headX + 14, headY + 9, 3, 5); // ear
      g.fillStyle(0xffffff, 1).fillRect(headX + 3, headY + 7, 5, 4);
      g.fillStyle(0x000000, 1).fillRect(headX + 3, headY + 8, 2, 2);
      g.fillStyle(0x000000, 1).fillRect(headX + 2, headY + 5, 7, 1); // raised brow
      g.fillStyle(GLASSES, 1).fillRect(headX + 2, headY + 6, 7, 1).fillRect(headX + 2, headY + 11, 7, 1).fillRect(headX + 8, headY + 6, 1, 6).fillRect(headX + 9, headY + 8, 5, 1);
      g.fillStyle(HAIR, 1).fillRect(headX + 1, headY + 14, 6, 2); // moustache
      g.fillStyle(0x7a4a3a, 1).fillRect(headX + 3, headY + 17, 4, 1);
      g.fillStyle(SKIN, 1).fillRect(cx - 4, headY + 21, 8, 2);
      g.fillStyle(CHAIR, 1).fillRect(cx - 14, top + 30, 28, 12);
    } else {
      // Front view: angry Thorvald.
      g.fillStyle(SKIN_ANGRY, 1).fillRect(headX, headY + 2, 22, 19);
      g.fillStyle(SKIN_ANGRY, 1).fillRect(headX - 2, headY + 8, 2, 6).fillRect(headX + 22, headY + 8, 2, 6);
      g.fillStyle(HAIR, 1).fillRect(headX - 1, headY - 3, 24, 6).fillRect(headX, headY, 3, 8).fillRect(headX + 19, headY, 3, 8);
      g.fillStyle(HAIR_LIGHT, 1).fillRect(headX + 4, headY - 3, 12, 2);
      // Brows (angled).
      g.fillStyle(0x000000, 1);
      g.fillRect(headX + 3, headY + 6, 3, 2).fillRect(headX + 6, headY + 7, 3, 2);
      g.fillRect(headX + 16, headY + 6, 3, 2).fillRect(headX + 13, headY + 7, 3, 2);
      // Eyes.
      g.fillStyle(0xffffff, 1).fillRect(headX + 4, headY + 9, 5, 4).fillRect(headX + 13, headY + 9, 5, 4);
      g.fillStyle(0xcc0000, 1).fillRect(headX + 6, headY + 10, 2, 2).fillRect(headX + 14, headY + 10, 2, 2);
      // Round dark glasses.
      g.fillStyle(GLASSES, 1)
        .fillRect(headX + 3, headY + 8, 7, 1).fillRect(headX + 3, headY + 13, 7, 1).fillRect(headX + 3, headY + 8, 1, 6).fillRect(headX + 9, headY + 8, 1, 6)
        .fillRect(headX + 12, headY + 8, 7, 1).fillRect(headX + 12, headY + 13, 7, 1).fillRect(headX + 12, headY + 8, 1, 6).fillRect(headX + 18, headY + 8, 1, 6)
        .fillRect(headX + 10, headY + 9, 2, 1);
      // Thick moustache.
      g.fillStyle(HAIR, 1).fillRect(headX + 5, headY + 14, 12, 2).fillRect(headX + 4, headY + 15, 2, 2).fillRect(headX + 16, headY + 15, 2, 2);
      // Shouting mouth.
      g.fillStyle(0x3a0000, 1).fillRect(headX + 7, headY + 16, 8, 4);
      g.fillStyle(0xffffff, 1).fillRect(headX + 8, headY + 16, 6, 1);
      // Neck and open white shirt collar (no tie).
      g.fillStyle(SKIN_ANGRY, 1).fillRect(cx - 4, headY + 21, 8, 2);
      g.fillStyle(0xffffff, 1).fillRect(cx - 7, top + 24, 14, 4).fillRect(cx - 5, top + 28, 10, 6).fillRect(cx - 3, top + 34, 6, 4);
      g.fillStyle(SKIN_ANGRY, 1).fillRect(cx - 2, top + 24, 4, 5);
      // Steam puffs.
      g.fillStyle(0xc8ccd8, 1);
      if (steam === 0) {
        g.fillRect(headX - 8, headY + 2, 4, 4).fillRect(headX + 26, headY, 4, 4);
      } else {
        g.fillRect(headX - 10, headY - 2, 4, 4).fillRect(headX + 28, headY + 3, 4, 4);
      }
    }

    // Desk (in front of him), mug and his own laptop.
    g.fillStyle(DESK, 1).fillRect(this.bossX - 60, deskY, 140, 6);
    g.fillStyle(DESK_DARK, 1).fillRect(this.bossX - 60, deskY + 6, 140, 2);
    g.fillStyle(DESK_DARK, 1)
      .fillRect(this.bossX - 56, deskY + 8, 4, Math.max(0, bottom - deskY - 8))
      .fillRect(this.bossX + 72, deskY + 8, 4, Math.max(0, bottom - deskY - 8));
    g.fillStyle(COLORS.ink, 1).fillRect(this.bossX - 50, deskY - 8, 8, 8);
    g.fillStyle(0x3a2418, 1).fillRect(this.bossX - 49, deskY - 7, 6, 2);
    g.fillStyle(COLORS.ink, 1).fillRect(this.bossX - 42, deskY - 6, 2, 4);
    // Laptop seen from the back when he faces away, lid towards us when he faces us.
    g.fillStyle(0x8a8fa6, 1).fillRect(this.bossX + 30, deskY - 12, 26, 12);
    g.fillStyle(0xb8bccc, 1).fillRect(this.bossX + 41, deskY - 8, 4, 4);
  }
}
