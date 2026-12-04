import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, LAYOUT } from '../config';
import { COLORS, CSS, pixelText, termText } from '../ui/theme';
import { Audio } from '../audio/Audio';
import { ThorvaldTwist } from './ThorvaldTwist';
import { state } from '../core/GameState';
import { MINIGAMES, TWIST_HOW_TO } from '../data/minigames';
import { LORE } from '../data/lore';
import type { HintLevel, Level, MinigameFailReason, MinigameLaunchData } from '../core/types';
import { drawThorvaldPreviewStrip, drawTutorialPreview, TUTORIAL_PREVIEW_WIDTH } from './tutorialPreview';

const HEADER_H = 44;
const FOOTER_H = 28;
/** Milliseconds the result stays up before the office is back. A failure gets longer: there is an answer to look at. */
const RESULT_MS = { win: 750, lose: 1300 };
/** Height reserved at the bottom of the content area for the Thorvald twist strip. */
export const TWIST_STRIP_H = 72;

/**
 * Base class for every minigame. A minigame is a Phaser scene launched over the
 * paused office. Subclasses implement `build()` (and optionally `tick()` and
 * `autoStep()`); they must NOT override init/create/update.
 *
 * The base draws the monitor panel, the header (title, level, issue, giver),
 * the timer bar and the footer with controls, runs the time limit, and ends the
 * game with `win()` / `lose()`.
 */
export abstract class BaseMinigame extends Phaser.Scene {
  protected mg!: MinigameLaunchData;
  protected level: Level = 1;
  protected hint: HintLevel = 'none';
  /** Area subclasses draw in (inside the panel, below the header, above the footer / twist strip). */
  protected content!: Phaser.Geom.Rectangle;
  /** Seconds left before time runs out. */
  protected timeLeft = 0;

  private timeLimit = 0;
  private finished = false;
  private hintsTaken = 0;
  private timerFill!: Phaser.GameObjects.Rectangle;
  private timerWidth = 0;
  private twist: ThorvaldTwist | null = null;
  /** False while a briefing is up: no timer, no game. */
  private started = false;
  /** True while this scene holds the day clock for a briefing. */
  private holdingClock = false;

  /** Title shown in the header. */
  protected abstract readonly title: string;
  /** One short line of controls shown in the footer, e.g. "Piltaster: velg  ·  Enter: bekreft". */
  protected abstract readonly controls: string;

  /** Build the game inside `this.content`. Called once per launch, after the frame is drawn. */
  protected abstract build(): void;

  /** Pick this round's rules once when they need to be shown before play. */
  protected prepareChecklist(): readonly string[] | null { return null; }

  /** Called every frame while the game runs. `dt` in seconds. */
  protected tick(_dt: number): void {}

  /**
   * Thorvald twist: ChatGPT performs ONE correct step towards solving the game
   * (e.g. resolves the next conflict line). Called repeatedly while the player
   * holds SPACE. Call `win()` yourself when the last step is done. Only
   * merge-conflict and code-review get the twist; others can ignore this.
   */
  protected autoStep(): void {}

  /**
   * Called once when the game is lost, before the result is shown. Show what the
   * right answer was here (mark the correct row, the remaining bugs, ...), so a
   * failure teaches something. The "FEILET" banner covers the header only.
   */
  protected revealAnswer(_reason: MinigameFailReason): void {}

  init(data: MinigameLaunchData): void {
    this.mg = data;
    this.level = data.level;
    this.hint = data.hint;
    this.timeLimit = data.timeLimit;
    this.timeLeft = data.timeLimit;
    this.finished = false;
    this.hintsTaken = 0;
    this.twist = null;
    this.started = false;
    this.holdingClock = false;
  }

  create(): void {
    const p = LAYOUT.minigamePanel;
    this.input.enabled = true;
    if (this.input.keyboard) this.input.keyboard.enabled = true;

    // Dim the office behind the monitor and swallow clicks.
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.55).setOrigin(0).setInteractive();

    // Monitor frame.
    const g = this.add.graphics();
    g.fillStyle(0x0b0c14, 1).fillRect(p.x - 6, p.y - 6, p.w + 12, p.h + 12);
    g.fillStyle(COLORS.panel, 1).fillRect(p.x, p.y, p.w, p.h);
    g.lineStyle(2, COLORS.border, 1).strokeRect(p.x + 1, p.y + 1, p.w - 2, p.h - 2);
    g.fillStyle(COLORS.panelLight, 1).fillRect(p.x, p.y, p.w, HEADER_H);
    g.fillStyle(COLORS.panelLight, 1).fillRect(p.x, p.y + p.h - FOOTER_H, p.w, FOOTER_H);

    // Header: title, level, issue + giver.
    pixelText(this, p.x + 14, p.y + 8, this.title, 16, CSS.ink);
    const lvl = pixelText(this, p.x + p.w - 14, p.y + 8, `NIVÅ ${this.level}`, 16, this.level === 3 ? CSS.bad : this.level === 2 ? CSS.warn : CSS.good);
    lvl.setOrigin(1, 0);
    // Second header line: what the giver said about the issue, if it fits; otherwise just who gave it.
    const from = termText(this, p.x + 14, p.y + 26, `Issue #${this.mg.issueNumber} fra ${this.mg.giverLabel}`, 16, CSS.muted);
    if (this.mg.issueLine && this.mg.giverName) {
      from.setText(`#${this.mg.issueNumber} · ${this.mg.giverName}: «${this.mg.issueLine}»`);
      if (from.width > p.w - 28) from.setText(`Issue #${this.mg.issueNumber} fra ${this.mg.giverLabel}`);
    }

    // Timer bar along the bottom of the header.
    this.timerWidth = p.w;
    this.add.rectangle(p.x, p.y + HEADER_H - 4, p.w, 4, 0x000000, 0.5).setOrigin(0);
    this.timerFill = this.add.rectangle(p.x, p.y + HEADER_H - 4, p.w, 4, COLORS.accent).setOrigin(0);

    // Footer: controls.
    termText(this, p.x + 14, p.y + p.h - FOOTER_H + 4, this.controls, 20, CSS.muted);

    const twistH = this.mg.twist === 'thorvald' ? TWIST_STRIP_H : 0;
    this.content = new Phaser.Geom.Rectangle(p.x + 16, p.y + HEADER_H + 10, p.w - 32, p.h - HEADER_H - FOOTER_H - 20 - twistH);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.twist?.destroy();
      this.twist = null;
      this.releaseClock();
    });

    const checklist = this.prepareChecklist();
    const unseen = this.tutorialKeys().filter((k) => !state.tutorialsSeen.has(k));
    if (unseen.length > 0) this.showTutorial(unseen, checklist);
    else if (checklist) this.showChecklist(checklist);
    else this.begin();
  }

  /** Starts the actual game: the twist strip, the subclass's build() and the timer. */
  private begin(): void {
    const p = LAYOUT.minigamePanel;
    if (this.mg.twist === 'thorvald') {
      const area = new Phaser.Geom.Rectangle(p.x + 8, this.content.bottom + 6, p.w - 16, TWIST_STRIP_H - 8);
      this.twist = new ThorvaldTwist({
        scene: this,
        area,
        onAutoStep: () => {
          if (!this.finished) this.autoStep();
        },
        onCaught: () => this.lose('caught'),
      });
    }
    this.build();
    this.started = true;
  }

  // ---------------------------------------------------------------- tutorial

  private tutorialKeys(): string[] {
    const keys: string[] = [this.mg.key];
    if (this.mg.twist) keys.push(`twist:${this.mg.twist}`);
    return keys;
  }

  /**
   * First time a minigame (or the Thorvald twist) shows up in a run: explain it
   * before anything starts. The minigame timer and the day clock both wait until
   * the player presses Enter/Space or clicks.
   */
  private showTutorial(unseen: string[], checklist: readonly string[] | null): void {
    const p = LAYOUT.minigamePanel;
    const top = p.y + HEADER_H;
    const bottom = p.y + p.h - FOOTER_H;
    const left = p.x + 24;
    const right = p.x + p.w - 24;
    const overlay = this.showBriefing(checklist ? 'NESTE' : 'START', () => {
      for (const k of unseen) state.tutorialsSeen.add(k);
      if (checklist) this.showChecklist(checklist);
      else this.startAfterBriefing();
    });

    const def = MINIGAMES[this.mg.key];
    const showGame = unseen.includes(this.mg.key);
    const showTwist = unseen.includes('twist:thorvald');
    const combined = showGame && showTwist;
    const previewX = right - TUTORIAL_PREVIEW_WIDTH;
    const bodyY = top + (combined ? 66 : 83);
    overlay.add(pixelText(this, left, top + 14, showGame ? 'FØRSTE GANG? SLIK SPILLER DU' : 'THORVALD-VRI', 14, CSS.warn));
    overlay.add(termText(this, left, top + 37, showGame ? def.description : 'Bruk ChatGPT mens Thorvald ser bort.', 24, CSS.ink));

    let y = bodyY + 5;
    const steps = showGame ? def.howTo : TWIST_HOW_TO;
    steps.forEach((line, index) => {
      const step = termText(this, left + 32, y, line, 20, CSS.code).setWordWrapWidth(previewX - left - 50);
      overlay.add([
        this.add.rectangle(left, y, 22, 22, COLORS.panelLight).setOrigin(0),
        termText(this, left + 11, y, String(index + 1), 20, CSS.accent).setOrigin(0.5, 0),
        step,
      ]);
      y += step.height + 8;
    });
    drawTutorialPreview(this, overlay, previewX, bodyY, showGame ? this.mg.key : 'thorvald');
    if (combined) {
      drawThorvaldPreviewStrip(this, overlay, left, bottom - 102, right - left);
    } else if (showGame) {
      const flavor = LORE.minigames[this.mg.key].flavor;
      overlay.add(termText(this, left, bottom - 76, `// ${flavor}`, 20, CSS.comment));
    }
  }

  private showChecklist(rules: readonly string[]): void {
    const overlay = this.showBriefing('START', () => this.startAfterBriefing());
    const p = LAYOUT.minigamePanel;
    const left = p.x + 24;
    const top = p.y + HEADER_H;
    const listY = top + 54;
    const rowH = 36;
    const listH = 38 + rules.length * rowH + 8;

    overlay.add([
      pixelText(this, left, top + 18, 'SJEKKLISTE FOR DENNE RUNDEN', 14, CSS.warn),
      this.add.rectangle(left, listY, p.w - 48, listH, COLORS.bg).setOrigin(0).setStrokeStyle(1, COLORS.border),
      termText(this, left + 16, listY + 8, 'Avvis linjer med', 22, CSS.muted),
    ]);
    rules.forEach((rule, index) => {
      const y = listY + 38 + index * rowH;
      overlay.add([
        this.add.rectangle(left + 16, y, p.w - 80, rowH - 4, COLORS.panel).setOrigin(0),
        termText(this, left + 28, y + 3, '×', 24, CSS.bad),
        termText(this, left + 54, y + 3, rule, 24, CSS.ink),
      ]);
    });
    overlay.add(termText(this, left, listY + listH + 10, 'Godkjenn resten. Sjekklista er synlig mens koden ruller.', 22, CSS.code));
  }

  /** Draw a briefing and wait for a fresh confirmation before proceeding. */
  private showBriefing(action: 'NESTE' | 'START', onContinue: () => void): Phaser.GameObjects.Container {
    if (!state.paused) {
      state.setPaused(true);
      this.holdingClock = true;
    }

    const p = LAYOUT.minigamePanel;
    const top = p.y + HEADER_H;
    const bottom = p.y + p.h - FOOTER_H;
    const left = p.x + 24;
    const right = p.x + p.w - 24;
    const overlay = this.add.container(0, 0).setDepth(40);
    const bg = this.add.rectangle(p.x + 2, top, p.w - 4, bottom - top, COLORS.panel)
      .setOrigin(0)
      .setInteractive({ useHandCursor: true });
    overlay.add(bg);

    const buttonW = 278;
    overlay.add([
      this.add.rectangle(left, bottom - 44, right - left, 1, COLORS.border).setOrigin(0),
      this.add.rectangle(left + 1, bottom - 28, 3, 13, COLORS.muted).setOrigin(0),
      this.add.rectangle(left + 7, bottom - 28, 3, 13, COLORS.muted).setOrigin(0),
      termText(this, left + 20, bottom - 31, 'Klokka står stille til du starter.', 20, CSS.muted),
      this.add.rectangle(right - buttonW, bottom - 37, buttonW, 32, COLORS.panelLight).setOrigin(0)
        .setStrokeStyle(1, COLORS.accent),
      pixelText(this, right - buttonW + 11, bottom - 27, action, 12, CSS.accent),
      termText(this, right - 11, bottom - 30, 'Enter / Space / klikk', 18, CSS.ink).setOrigin(1, 0),
    ]);

    let done = false;
    const kb = this.input.keyboard;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'Enter' || e.key === ' ' || e.code === 'Space') {
        e.stopPropagation();
        close();
      }
    };
    const close = () => {
      if (done) return;
      done = true;
      kb?.off('keydown', onKey);
      overlay.destroy();
      Audio.sfx('select');
      onContinue();
    };
    kb?.on('keydown', onKey);
    bg.once('pointerdown', close);
    return overlay;
  }

  private startAfterBriefing(): void {
    // Let the confirming input clear before the game installs its controls.
    this.time.delayedCall(150, () => {
      if (this.finished) return;
      this.releaseClock();
      this.begin();
    });
  }

  private releaseClock(): void {
    if (!this.holdingClock) return;
    this.holdingClock = false;
    state.setPaused(false);
  }

  update(_time: number, deltaMs: number): void {
    if (this.finished || !this.started) return;
    const dt = deltaMs / 1000;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    const f = this.timeLimit > 0 ? this.timeLeft / this.timeLimit : 0;
    this.timerFill.width = this.timerWidth * f;
    this.timerFill.fillColor = f < 0.25 ? COLORS.bad : f < 0.5 ? COLORS.warn : COLORS.accent;
    if (this.timeLeft <= 0) {
      this.lose('timeout');
      return;
    }
    this.twist?.update(deltaMs);
    if (!this.finished) this.tick(dt);
  }

  /** True after win()/lose(); stop reacting to input when this is set. */
  protected get isFinished(): boolean {
    return this.finished;
  }

  /**
   * Ask for a hint. 'all' → always true. 'one' → true the first time only.
   * 'none' → false. Show the hint (e.g. with `hintComment`) only when this returns true.
   */
  protected takeHint(): boolean {
    if (this.hint === 'all') {
      this.hintsTaken++;
      return true;
    }
    if (this.hint === 'one' && this.hintsTaken === 0) {
      this.hintsTaken++;
      return true;
    }
    return false;
  }

  /** Render a hint the way the game shows hints: as a code comment, "// hint: ...". */
  protected hintComment(x: number, y: number, text: string, size = 20): Phaser.GameObjects.Text {
    return termText(this, x, y, `// hint: ${text}`, size, CSS.comment);
  }

  protected win(): void {
    this.finish(true);
  }

  protected lose(reason: MinigameFailReason = 'mistake'): void {
    this.finish(false, reason);
  }

  private finish(success: boolean, reason?: MinigameFailReason): void {
    if (this.finished) return;
    this.finished = true;
    if (this.input.keyboard) this.input.keyboard.enabled = false;
    // Caught by Thorvald: his strip stays up, frozen on the angry face, until the
    // scene closes (the shutdown handler removes it). Otherwise it goes right away.
    if (reason !== 'caught') {
      this.twist?.destroy();
      this.twist = null;
    }

    const p = LAYOUT.minigamePanel;
    const label = success
      ? 'FIKSET!'
      : reason === 'caught'
        ? 'TATT AV THORVALD!'
        : reason === 'timeout'
          ? 'TIDEN ER UTE'
          : 'FEILET';
    if (success) {
      this.add.rectangle(p.x, p.y + p.h / 2 - 34, p.w, 68, 0x000000, 0.8).setOrigin(0).setDepth(60);
      pixelText(this, p.x + p.w / 2, p.y + p.h / 2, label, 24, CSS.good).setOrigin(0.5).setDepth(61);
    } else {
      // A failure is announced in the header, so the game itself stays visible
      // with the right answer marked.
      this.revealAnswer(reason ?? 'mistake');
      this.add.rectangle(p.x, p.y, p.w, HEADER_H, 0x2a0a10, 1).setOrigin(0).setDepth(60);
      this.add.rectangle(p.x, p.y + HEADER_H - 3, p.w, 3, COLORS.bad, 1).setOrigin(0).setDepth(60);
      pixelText(this, p.x + p.w / 2, p.y + HEADER_H / 2 - 1, label, 24, CSS.bad).setOrigin(0.5).setDepth(61);
      this.cameras.main.shake(160, 0.004);
    }
    Audio.sfx(success ? 'success' : reason === 'caught' ? 'caught' : 'fail');

    this.time.delayedCall(success ? RESULT_MS.win : RESULT_MS.lose, () => {
      const cb = this.mg.onComplete;
      this.scene.stop();
      cb({ success, reason: success ? undefined : reason });
    });
  }
}
