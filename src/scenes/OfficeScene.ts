import Phaser from 'phaser';
import { BALANCE, LAYOUT } from '../config';
import { SCENES, launchMinigame, type MinigameOutcome } from '../core/flow';
import { state } from '../core/GameState';
import { CHARACTERS, CHARACTER_ORDER, TIER_STATS } from '../data/characters';
import { PEOPLE } from '../data/people';
import { LORE, pickLine } from '../data/lore';
import { ISSUES_BY_GIVER, MINIGAMES } from '../data/minigames';
import { BOOSTERS, BOOSTER_IDS } from '../data/boosters';
import { TEAMMATES, type TeammateDef } from '../data/teammates';
import { Audio } from '../audio/Audio';
import type { BoosterId, CharacterId, ConversationState, MinigameKey, NpcId, PersonId, RandomEventId } from '../core/types';
import { COLORS, CSS, pixelText, termText } from '../ui/theme';
import {
  DESKS,
  DESK_H,
  NPC_HOMES,
  PERSON_IDS,
  PLAYER_START,
  TEAMMATE_HOMES,
  THORVALD_ROUTE,
  WORLD_H,
  WORLD_W,
  angleDiff,
  colliders,
  distToRect,
  feetFree,
  rect,
  sightDistance,
  type DeskDef,
  type Rect,
} from '../office/layout';
import {
  WALK_CYCLE,
  alignCharacterFeet,
  boosterKey,
  charKey,
  characterTopY,
  crouchKey,
  ensureOfficeTextures,
  playerSkin,
  type Dir,
} from '../office/textures';
import { buildWorld } from '../office/world';
import { Npc } from '../office/Npc';

const DEG = Math.PI / 180;
const CLOSE_UP_ZOOM = 1.5;
/** Seconds of being in view before the person starts talking. */
const SPOT_SECONDS = 0.4;
/** Per-person cooldown after a conversation. */
const NPC_TALK_COOLDOWN = 12;
/** Nobody starts a conversation this long after a conversation or a minigame. */
const GRACE_SECONDS = 2.5;
/** Distance (feet to feet) to take an issue. */
const ISSUE_RANGE = 52;
/** Distance from the feet to a desk to crawl under it. */
const HIDE_RANGE = 20;
const PICKUP_RANGE = 20;
/** Bumping into someone counts as being seen, whatever way they face. */
const BUMP_RANGE = 20;
const UI_DEPTH = 10000;

type HideState = 'none' | 'entering' | 'hidden';

interface IssueSlot {
  giver: NpcId;
  keys: MinigameKey[];
  /** `line` is what the giver says about this issue (may be empty). */
  open: { key: MinigameKey; number: number; line: string } | null;
  /** Seconds the open issue stays locked after a failed attempt. */
  lock: number;
  lockTotal: number;
  /** Seconds until a new issue appears (when none is open). */
  next: number;
  lastKey: MinigameKey | null;
  bubble: Phaser.GameObjects.Container;
  bubbleText: Phaser.GameObjects.Text;
  bubbleMark: Phaser.GameObjects.Text;
  ring: Phaser.GameObjects.Graphics;
}

/** One of the two consultants you did not pick: a colleague who helps when asked. */
interface Mate {
  def: TeammateDef;
  name: string;
  npc: Npc<CharacterId>;
  /** Seconds until they can help again. */
  wait: number;
  /** "Ready" sign over their head, showing what they hand out. */
  bubble: Phaser.GameObjects.Container;
}

interface FloorBooster {
  id: BoosterId;
  x: number;
  y: number;
  icon: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Ellipse;
  glow: Phaser.GameObjects.Ellipse;
}

export type OfficeTarget = { x: number; y: number } & (
  { kind: 'issue'; number: number } | { kind: 'booster' | 'teammate'; id: BoosterId }
);

type Keys = Record<'W' | 'A' | 'S' | 'D' | 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | 'SPACE' | 'E' | 'N', Phaser.Input.Keyboard.Key>;

/** Display name of a person: "Kari (Tech lead)", or just the role when the name is the role. */
function personLabel(id: PersonId): string {
  if (id === 'thorvald') return `${LORE.thorvald.name} (${LORE.thorvald.title})`;
  const name = LORE.people[id].name;
  const role = PEOPLE[id].role;
  return name === role ? role : `${name} (${role})`;
}

/** Label shown in the minigame header: "Kari (Tech lead)". */
function giverLabel(id: NpcId): string {
  const name = LORE.people[id].name;
  const role = PEOPLE[id].role;
  return name === role ? role : `${name} (${role})`;
}

function randRange([a, b]: readonly [number, number]): number {
  return a + Math.random() * (b - a);
}

/**
 * The office: the heart of the game. Walk around, take issues from the project
 * people, avoid being caught in conversations, hide under desks and pick up
 * boosters. Time, progress and win/lose live in GameState.
 */
export class OfficeScene extends Phaser.Scene {
  private player!: Phaser.Types.Physics.Arcade.SpriteWithDynamicBody;
  private playerSkin = '';
  private pDir: Dir = 'up';
  private pFlip = false;
  private pStep = 0;
  private keys!: Keys;

  private npcs: Npc[] = [];
  private npcById = new Map<PersonId, Npc>();
  private alertMarks = new Map<PersonId, Phaser.GameObjects.Text>();
  private mates: Mate[] = [];
  private talkBubble!: Phaser.GameObjects.Container;
  private talkText!: Phaser.GameObjects.Text;
  private talkingId: PersonId | null = null;

  private cones!: Phaser.GameObjects.Graphics;
  private blockers: Rect[] = [];
  private spawnBlockers: Rect[] = [];

  private issues: IssueSlot[] = [];
  private issueCounter = 100;

  private floorBoosters: FloorBooster[] = [];
  private boosterTimer = 0;

  private hideState: HideState = 'none';
  private hideT = 0;
  private hideDesk = -1;
  private standPos = { x: 0, y: 0 };
  private hideBar!: Phaser.GameObjects.Graphics;

  private grace = 0;
  private clock = 0;
  private screens: Phaser.GameObjects.Image[] = [];
  private rackLeds: Phaser.GameObjects.Rectangle[] = [];
  private deskDepth: number[] = [];
  private ledTimer = 0;
  private brokenShown = false;
  private visitTint!: Phaser.GameObjects.Rectangle;
  private closeUp = false;
  private headphones!: Phaser.GameObjects.Image;
  private prompt!: Phaser.GameObjects.Text;
  /** What the giver says about the issue you are standing next to. */
  private quote!: Phaser.GameObjects.Text;
  private nameLabel!: Phaser.GameObjects.Text;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private stateHandlers: [string, (...args: any[]) => void][] = [];

  constructor() {
    super(SCENES.office);
  }

  // ================================================================== setup

  create(): void {
    this.resetFields();
    const o = LAYOUT.office;
    const cam = this.cameras.main;
    cam.setViewport(o.x, o.y, o.w, o.h);
    cam.setBounds(0, 0, WORLD_W, WORLD_H);
    cam.setBackgroundColor(COLORS.bg);
    this.physics.world.setBounds(0, 0, WORLD_W, WORLD_H);

    const characterId = state.run?.characterId ?? 'blazej';
    this.playerSkin = playerSkin(characterId);
    ensureOfficeTextures(this, PERSON_IDS);

    const world = buildWorld(this);
    this.screens = world.screens;
    this.rackLeds = world.rackLeds;
    this.deskDepth = world.deskDepth;

    this.blockers = colliders();
    this.spawnBlockers = [...this.blockers, ...DESKS.map((d) => rect(d.x, d.y - 26, d.w, 32))];
    const zones = this.blockers.map((r) => {
      const z = this.add.zone(r.x + r.w / 2, r.y + r.h / 2, r.w, r.h);
      this.physics.add.existing(z, true);
      return z;
    });

    this.cones = this.add.graphics().setDepth(-50);

    this.createPlayer();
    this.applyOfficeZoom();
    this.physics.add.collider(this.player, zones);
    this.createNpcs();
    this.createMates();
    this.createUi();
    this.createIssues();

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE,E,N') as Keys;
    kb.on('keydown-Z', (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || state.paused) return;
      event.stopPropagation();
      this.closeUp = !this.closeUp;
      this.applyOfficeZoom();
    });

    this.onState('conversation-start', (c: ConversationState) => this.onConversationStart(c));
    this.onState('conversation-end', () => this.onConversationEnd());
    this.onState('random-event', (id: RandomEventId) => this.onRandomEvent(id));

    this.events.on(Phaser.Scenes.Events.RESUME, this.onResume, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);

    // A day may start mid-conversation only in theory; keep everything consistent.
    state.setHiding(false);
    this.drawCones();
  }

  private resetFields(): void {
    this.pDir = 'up';
    this.pFlip = false;
    this.pStep = 0;
    this.npcs = [];
    this.npcById = new Map();
    this.alertMarks = new Map();
    this.mates = [];
    this.talkingId = null;
    this.blockers = [];
    this.spawnBlockers = [];
    this.issues = [];
    this.issueCounter = 99 + ((state.day?.index ?? 1) - 1) * 20 + Math.floor(Math.random() * 4);
    this.floorBoosters = [];
    this.boosterTimer = this.boosterInterval() * 0.4;
    this.hideState = 'none';
    this.hideT = 0;
    this.hideDesk = -1;
    this.standPos = { x: 0, y: 0 };
    this.grace = 2;
    this.clock = 0;
    this.screens = [];
    this.rackLeds = [];
    this.deskDepth = [];
    this.ledTimer = 0;
    this.brokenShown = false;
    this.stateHandlers = [];
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private onState(event: string, fn: (...args: any[]) => void): void {
    state.on(event, fn, this);
    this.stateHandlers.push([event, fn]);
  }

  private onShutdown(): void {
    for (const [event, fn] of this.stateHandlers) state.off(event, fn, this);
    this.stateHandlers = [];
    this.events.off(Phaser.Scenes.Events.RESUME, this.onResume, this);
    if (this.hideState === 'hidden') state.setHiding(false);
    this.hideState = 'none';
  }

  private onResume(): void {
    // Back from a minigame or the pause screen: forget keys released meanwhile
    // and give the player a moment before anyone pounces.
    this.input.keyboard?.resetKeys();
    this.grace = Math.max(this.grace, 1);
  }

  private createPlayer(): void {
    const player = this.physics.add.sprite(PLAYER_START.x, PLAYER_START.y, charKey(this.playerSkin, 'up', 0));
    player.setCollideWorldBounds(true);
    player.setDepth(player.y);
    this.player = player;
    this.alignStandingPlayer();
    player.body.updateFromGameObject();
  }

  private alignStandingPlayer(): void {
    const { player } = this;
    alignCharacterFeet(player);
    // Arcade scales the body with the sprite. Convert the foot box to texture pixels.
    const width = 16 / player.scaleX;
    const height = 10 / player.scaleY;
    if (player.body.sourceWidth !== width || player.body.sourceHeight !== height) {
      player.body.setSize(width, height, false);
    }
    player.body.setOffset(player.displayOriginX - width / 2, player.displayOriginY - height);
  }

  private applyOfficeZoom(): void {
    const camera = this.cameras.main;
    if (this.closeUp) camera.setZoom(CLOSE_UP_ZOOM).startFollow(this.player, true);
    else camera.stopFollow().setZoom(1).setScroll(0, 0);
  }

  /** Currently available interactions the close-up camera can point to. */
  getNavigationTargets(): OfficeTarget[] {
    if (this.cameras.main.zoom <= 1) return [];

    const targets: OfficeTarget[] = [];
    if (!state.isBuildBroken()) {
      for (const slot of this.issues) {
        if (slot.open && slot.lock <= 0 && slot.bubble.visible) {
          targets.push({ kind: 'issue', number: slot.open.number, x: slot.bubble.x, y: slot.bubble.y });
        }
      }
    }
    for (const { id, icon } of this.floorBoosters) {
      targets.push({ kind: 'booster', id, x: icon.x, y: icon.y });
    }
    for (const { def, wait, bubble } of this.mates) {
      if (wait <= 0 && bubble.visible) targets.push({ kind: 'teammate', id: def.gives, x: bubble.x, y: bubble.y });
    }
    return targets;
  }

  private createNpcs(): void {
    const day = state.day?.index ?? 1;
    // Dagens vri can send colleagues away for the day and make Thorvald walk faster.
    const absent = state.twistValue('absent', []);
    const thorvaldSpeed = Math.min(80, 52 + 6 * (day - 1)) * state.twistValue('thorvaldSpeed', 1);
    for (const id of PERSON_IDS) {
      if (id !== 'thorvald' && absent.includes(id)) continue;
      const npc =
        id === 'thorvald'
          ? new Npc(this, id, { route: THORVALD_ROUTE, speed: thorvaldSpeed }, this.blockers)
          : new Npc(this, id, { home: NPC_HOMES[id] }, this.blockers);
      this.npcs.push(npc);
      this.npcById.set(id, npc);
      const mark = pixelText(this, npc.x, npc.y - 60, '!', 16, CSS.bad)
        .setOrigin(0.5, 1)
        .setDepth(UI_DEPTH + 2)
        .setStroke(CSS.bg, 4)
        .setVisible(false);
      this.alertMarks.set(id, mark);
    }
  }

  /** The two consultants you did not pick sit in the office as colleagues who can help. */
  private createMates(): void {
    const me = state.run?.characterId ?? 'blazej';
    CHARACTER_ORDER.filter((id) => id !== me).forEach((id, i) => {
      const home = TEAMMATE_HOMES[i];
      if (!home) return;
      const def = TEAMMATES[id];
      const npc = new Npc<CharacterId>(this, id, { home, skin: playerSkin(id) }, this.blockers);
      const bg = this.add.graphics();
      bg.fillStyle(COLORS.panel, 0.95).fillRoundedRect(-14, -14, 28, 26, 4);
      bg.lineStyle(2, COLORS.good, 1).strokeRoundedRect(-14, -14, 28, 26, 4);
      bg.fillStyle(COLORS.good, 1).fillTriangle(-4, 12, 4, 12, 0, 17);
      const icon = this.add.image(0, -1, boosterKey(def.gives)).setScale(0.75);
      const bubble = this.add.container(0, 0, [bg, icon]).setDepth(UI_DEPTH).setVisible(false);
      this.mates.push({ def, name: CHARACTERS[id].name, npc, wait: BALANCE.teammate.firstAfterSeconds, bubble });
    });
  }

  private nearestMate(): { mate: Mate; dist: number } | null {
    let best: { mate: Mate; dist: number } | null = null;
    for (const mate of this.mates) {
      const dist = Math.hypot(mate.npc.x - this.player.x, mate.npc.y - this.player.y);
      if (dist <= ISSUE_RANGE && (!best || dist < best.dist)) best = { mate, dist };
    }
    return best;
  }

  /** Press E next to a teammate: they hand over their thing, then need a while before the next time. */
  private askMate(m: Mate): void {
    const lore = LORE.teammates[m.def.id];
    if (m.wait > 0) {
      Audio.sfx('error');
      state.emit('toast', `${m.name}: ${pickLine(lore.busyLines)}`, 'info');
      return;
    }
    m.wait = BALANCE.teammate.cooldownSeconds;
    state.applyBooster(m.def.gives, true);
    state.emit('toast', `${m.name}: ${pickLine(lore.helpLines)}`, 'good');
    this.floatText(m.npc.x, m.npc.y - 64, `+ ${BOOSTERS[m.def.gives].name}`, CSS.good);
    this.tweens.add({
      targets: m.bubble,
      scale: 0,
      duration: 180,
      ease: 'Back.In',
      onComplete: () => m.bubble.setVisible(false),
    });
  }

  private updateMates(dt: number): void {
    for (const m of this.mates) {
      // They turn towards you when you come over, like a colleague would.
      const dist = Math.hypot(m.npc.x - this.player.x, m.npc.y - this.player.y);
      const greet = dist < 70 && this.hideState !== 'hidden';
      m.npc.setLookAt(greet ? { x: this.player.x, y: this.player.y } : null);
      m.npc.update(dt);
      if (m.wait > 0) {
        m.wait = Math.max(0, m.wait - dt);
        if (m.wait <= 0) {
          this.tweens.killTweensOf(m.bubble);
          m.bubble.setVisible(true).setScale(0);
          this.tweens.add({ targets: m.bubble, scale: 1, duration: 260, ease: 'Back.Out' });
        }
      }
      if (m.bubble.visible) {
        const bob = Math.round(Math.sin(this.clock * 3 + m.npc.x) * 2);
        m.bubble.setPosition(Math.round(m.npc.x), Math.round(m.npc.y - 66 + bob));
      }
    }
  }

  private createUi(): void {
    this.talkText = termText(this, 0, -1, '...', 20, CSS.bg).setOrigin(0.5, 0.5);
    const tg = this.add.graphics();
    tg.fillStyle(COLORS.ink, 1).fillRoundedRect(-17, -10, 34, 18, 5);
    tg.fillTriangle(-4, 7, 4, 7, 0, 13);
    this.talkBubble = this.add.container(0, 0, [tg, this.talkText]).setDepth(UI_DEPTH + 1).setVisible(false);

    this.hideBar = this.add.graphics().setDepth(UI_DEPTH + 3);
    this.prompt = termText(this, 0, 0, '', 20, CSS.ink)
      .setOrigin(0.5, 1)
      .setDepth(UI_DEPTH + 5)
      .setBackgroundColor('#1b1d2ee6')
      .setPadding(6, 1, 6, 1)
      .setVisible(false);
    this.quote = termText(this, 0, 0, '', 18, CSS.ink)
      .setOrigin(0.5, 1)
      .setDepth(UI_DEPTH + 5)
      .setAlign('center')
      .setWordWrapWidth(380)
      .setBackgroundColor('#1b1d2ee6')
      .setPadding(6, 1, 6, 1)
      .setVisible(false);
    this.nameLabel = termText(this, 0, 0, '', 16, CSS.muted)
      .setOrigin(0.5, 0)
      .setDepth(UI_DEPTH - 1)
      .setBackgroundColor('#0d0e17aa')
      .setPadding(3, 0, 3, 0)
      .setVisible(false);
    this.visitTint = this.add
      .rectangle(0, 0, WORLD_W, WORLD_H, 0xff8a5a, 0.07)
      .setOrigin(0, 0)
      .setDepth(UI_DEPTH - 10)
      .setVisible(false);
    this.headphones = this.add.image(0, 0, boosterKey('headphones')).setScale(0.75).setDepth(UI_DEPTH - 5).setVisible(false);
  }

  // ================================================================== issues

  private createIssues(): void {
    for (const [giver, keys] of Object.entries(ISSUES_BY_GIVER) as [NpcId, MinigameKey[]][]) {
      // A giver who is away today hands out nothing.
      if (!keys || keys.length === 0 || !this.npcById.has(giver)) continue;
      const bg = this.add.graphics();
      bg.fillStyle(COLORS.panel, 0.95).fillRoundedRect(-28, -11, 56, 20, 4);
      bg.lineStyle(2, COLORS.warn, 1).strokeRoundedRect(-28, -11, 56, 20, 4);
      bg.fillStyle(COLORS.warn, 1).fillTriangle(-4, 9, 4, 9, 0, 14);
      const mark = pixelText(this, -18, -1, '!', 8, CSS.warn).setOrigin(0.5, 0.5);
      const text = pixelText(this, 6, -1, '#000', 8, CSS.ink).setOrigin(0.5, 0.5);
      const ring = this.add.graphics();
      const bubble = this.add.container(0, 0, [bg, mark, text, ring]).setDepth(UI_DEPTH).setVisible(false);
      const slot: IssueSlot = {
        giver,
        keys,
        open: null,
        lock: 0,
        lockTotal: 1,
        next: 0,
        lastKey: null,
        bubble,
        bubbleText: text,
        bubbleMark: mark,
        ring,
      };
      this.openIssue(slot);
      this.issues.push(slot);
    }
  }

  private openIssue(slot: IssueSlot): void {
    // Not the one this person gave last time, and not one somebody else is holding out right now.
    const elsewhere = new Set(this.issues.filter((o) => o !== slot && o.open).map((o) => o.open!.key));
    let choices = slot.keys.filter((k) => k !== slot.lastKey && !elsewhere.has(k));
    if (choices.length === 0) choices = slot.keys.filter((k) => k !== slot.lastKey);
    if (choices.length === 0) choices = slot.keys;
    const key = choices[Math.floor(Math.random() * choices.length)];
    // Other teams file issues too, so the numbers jump a little.
    this.issueCounter += 1 + Math.floor(Math.random() * 3);
    slot.open = { key, number: this.issueCounter, line: pickLine(LORE.people[slot.giver].issueLines[key] ?? []) };
    slot.lastKey = key;
    slot.lock = 0;
    slot.bubbleText.setText(`#${this.issueCounter}`);
    slot.bubble.setVisible(true).setScale(0);
    this.tweens.add({ targets: slot.bubble, scale: 1, duration: 260, ease: 'Back.Out' });
  }

  private slotOf(id: PersonId): IssueSlot | undefined {
    return this.issues.find((s) => s.giver === id);
  }

  /** The open issue within reach, if any. */
  private nearestSlot(): { slot: IssueSlot; dist: number } | null {
    let best: { slot: IssueSlot; dist: number } | null = null;
    for (const slot of this.issues) {
      const npc = this.npcById.get(slot.giver);
      if (!slot.open || !npc) continue;
      const dist = Math.hypot(npc.x - this.player.x, npc.y - this.player.y);
      if (dist <= ISSUE_RANGE && (!best || dist < best.dist)) best = { slot, dist };
    }
    return best;
  }

  private hasOpenIssue(id: PersonId): boolean {
    return !!this.slotOf(id)?.open;
  }

  private tryTakeIssue(slot: IssueSlot): void {
    const open = slot.open;
    if (!open || slot.lock > 0) return;
    const number = open.number;
    this.player.setVelocity(0, 0);
    const started = launchMinigame(
      this,
      {
        key: open.key,
        giverLabel: giverLabel(slot.giver),
        giverName: LORE.people[slot.giver].name,
        issueLine: open.line,
        issueNumber: number,
      },
      (o) => this.onMinigameDone(slot, number, o),
    );
    if (started) {
      Audio.sfx('select');
      this.prompt.setVisible(false);
      this.quote.setVisible(false);
    }
  }

  private onMinigameDone(slot: IssueSlot, number: number, o: MinigameOutcome): void {
    // Ignore callbacks that outlived this office (scene restarted for a new day).
    if (!this.issues.includes(slot) || !this.player?.scene) return;
    this.grace = Math.max(this.grace, GRACE_SECONDS);
    this.input.keyboard?.resetKeys();
    const npc = this.npcById.get(slot.giver);
    if (!slot.open || slot.open.number !== number) return;
    if (o.result.success) {
      slot.open = null;
      slot.next = randRange(BALANCE.npcIssueCooldown) * state.twistValue('issueCooldown', 1);
      this.tweens.add({
        targets: slot.bubble,
        scale: 0,
        duration: 180,
        ease: 'Back.In',
        onComplete: () => slot.bubble.setVisible(false),
      });
      if (npc) this.floatText(npc.x, npc.y - 64, `#${number} lukket`, CSS.good);
    } else {
      slot.lock = o.noCooldown ? 0 : BALANCE.failCooldownSeconds;
      slot.lockTotal = Math.max(0.01, slot.lock);
      if (npc) this.floatText(npc.x, npc.y - 64, o.noCooldown ? 'Ctrl+Z! Prøv igjen' : `#${number} gjenåpnet`, o.noCooldown ? CSS.accent : CSS.bad);
    }
  }

  private updateIssues(dt: number): void {
    for (const slot of this.issues) {
      const npc = this.npcById.get(slot.giver)!;
      if (slot.open) {
        if (slot.lock > 0) slot.lock = Math.max(0, slot.lock - dt);
      } else {
        slot.next -= dt;
        if (slot.next <= 0) this.openIssue(slot);
      }
      if (!slot.bubble.visible) continue;
      const bob = Math.round(Math.sin(this.clock * 3 + npc.x) * 2);
      slot.bubble.setPosition(Math.round(npc.x), Math.round(npc.y - 62 + bob));
      const locked = slot.lock > 0;
      slot.bubbleText.setAlpha(locked ? 0.55 : 1);
      slot.bubbleMark.setVisible(!locked);
      slot.ring.clear();
      if (locked) {
        const frac = slot.lock / slot.lockTotal;
        slot.ring.lineStyle(2, COLORS.border, 1).strokeCircle(-18, -1, 5);
        slot.ring.lineStyle(2, COLORS.bad, 1);
        slot.ring.beginPath();
        slot.ring.arc(-18, -1, 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac, false);
        slot.ring.strokePath();
      }
    }
  }

  // ================================================================== conversations

  private onConversationStart(c: ConversationState): void {
    if (this.hideState === 'entering') this.cancelHide();
    this.player.setVelocity(0, 0);
    for (const n of this.npcs) n.alert = 0;
    const npc = this.npcById.get(c.personId);
    if (!npc) return;
    npc.talking = true;
    npc.setLookAt({ x: this.player.x, y: this.player.y });
    this.talkingId = c.personId;
  }

  private onConversationEnd(): void {
    for (const n of this.npcs) {
      if (!n.talking) continue;
      n.talking = false;
      n.setLookAt(null);
      n.cooldown = NPC_TALK_COOLDOWN;
    }
    this.talkingId = null;
    this.grace = Math.max(this.grace, GRACE_SECONDS);
  }

  private startInterrupt(npc: Npc): void {
    const id = npc.id;
    const name = id === 'thorvald' ? LORE.thorvald.name : LORE.people[id].name;
    const line = pickLine(id === 'thorvald' ? LORE.thorvald.checkInLines : LORE.people[id].interruptLines);
    if (!state.startConversation(id, name, line)) {
      npc.alert = 0;
      return;
    }
  }

  private canInterrupt(npc: Npc): boolean {
    return !npc.talking && npc.cooldown <= 0 && !this.hasOpenIssue(npc.id);
  }

  /** Is the player inside this person's (wall-clipped) view cone? */
  private inView(npc: Npc): boolean {
    if (this.hideState === 'hidden') return false;
    const px = this.player.x;
    const py = this.player.y - 16;
    const dx = px - npc.eyeX;
    const dy = py - npc.eyeY;
    const dist = Math.hypot(dx, dy);
    if (dist <= BUMP_RANGE) return true;
    if (dist > state.fovRadius(npc.id)) return false;
    const a = Math.atan2(dy, dx);
    const half = (state.fovAngleDeg(npc.id) / 2) * DEG;
    if (Math.abs(angleDiff(a, npc.facing)) > half) return false;
    return sightDistance(npc.eyeX, npc.eyeY, a, dist) >= dist - 1;
  }

  private updateDetection(dt: number): void {
    const detectable = this.grace <= 0 && !state.isUntouchable();
    let triggered = false;
    for (const npc of this.npcs) {
      npc.playerInView = this.inView(npc);
      const mark = this.alertMarks.get(npc.id)!;
      if (detectable && !triggered && npc.playerInView && this.canInterrupt(npc)) {
        if (npc.alert === 0 && this.clock - npc.lastSpotSfx > 1.5) {
          Audio.sfx('caught');
          npc.lastSpotSfx = this.clock;
          mark.setScale(1.8);
          this.tweens.add({ targets: mark, scale: 1, duration: 180, ease: 'Back.Out' });
        }
        npc.alert += dt;
        if (npc.alert >= SPOT_SECONDS) {
          triggered = true;
          this.startInterrupt(npc);
        }
      } else {
        npc.alert = Math.max(0, npc.alert - dt * 1.5);
      }
      const showMark = npc.alert > 0 && !npc.talking;
      mark.setVisible(showMark);
      if (showMark) {
        const y = characterTopY(npc.sprite) - 3 - Math.abs(Math.sin(this.clock * 14)) * 3;
        mark.setPosition(Math.round(npc.x), Math.round(y));
      }
    }
  }

  // ================================================================== hiding

  private nearestDesk(): number {
    let best = -1;
    let bestD = HIDE_RANGE;
    DESKS.forEach((d, i) => {
      const dist = distToRect(this.player.x, this.player.y, rect(d.x, d.y, d.w, DESK_H));
      if (dist <= bestD) {
        bestD = dist;
        best = i;
      }
    });
    return best;
  }

  private startHide(deskIdx: number): void {
    this.hideState = 'entering';
    this.hideT = 0;
    this.hideDesk = deskIdx;
    this.standPos = { x: this.player.x, y: this.player.y };
    this.player.setVelocity(0, 0);
  }

  private cancelHide(): void {
    this.hideState = 'none';
    this.hideT = 0;
    this.hideBar.clear();
  }

  private finishHide(): void {
    const d: DeskDef = DESKS[this.hideDesk];
    this.hideState = 'hidden';
    this.hideBar.clear();
    state.setHiding(true);
    Audio.sfx('hide');
    this.player.setVelocity(0, 0);
    this.player.body.enable = false;
    this.player.setTexture(crouchKey(this.playerSkin));
    this.player.setFlipX(false);
    alignCharacterFeet(this.player, true);
    this.player.setPosition(d.x + d.w / 2, d.y + DESK_H - 1);
    this.player.setDepth(this.deskDepth[this.hideDesk] - 0.5);
    this.player.setTint(0xb8b8d0);
  }

  private standUp(): void {
    this.hideState = 'none';
    state.setHiding(false);
    Audio.sfx('hide');
    this.player.clearTint();
    this.player.setTexture(charKey(this.playerSkin, 'down', 0));
    this.alignStandingPlayer();
    this.pDir = 'down';
    this.player.body.enable = true;
    this.player.body.reset(this.standPos.x, this.standPos.y);
    this.player.body.updateFromGameObject();
    this.player.setDepth(this.player.y);
  }

  private updateHide(dt: number): void {
    this.hideBar.clear();
    if (this.hideState !== 'entering') return;
    const total = TIER_STATS.hideEnterSeconds[state.character.boldness];
    this.hideT += dt;
    const frac = Math.min(1, this.hideT / total);
    const x = Math.round(this.player.x - 16);
    const y = Math.round(characterTopY(this.player) - 11);
    this.hideBar.fillStyle(COLORS.bg, 0.9).fillRect(x - 1, y - 1, 34, 6);
    this.hideBar.fillStyle(COLORS.accent, 1).fillRect(x, y, Math.round(32 * frac), 4);
    if (frac >= 1) this.finishHide();
  }

  // ================================================================== player

  private updatePlayer(dt: number, frozen: boolean): void {
    if (this.hideState === 'hidden') return;
    const k = this.keys;
    let vx = 0;
    let vy = 0;
    if (!frozen) {
      if (k.A.isDown || k.LEFT.isDown) vx -= 1;
      if (k.D.isDown || k.RIGHT.isDown) vx += 1;
      if (k.W.isDown || k.UP.isDown) vy -= 1;
      if (k.S.isDown || k.DOWN.isDown) vy += 1;
    }
    const moving = vx !== 0 || vy !== 0;
    const speed = state.walkSpeed();
    if (moving) {
      const len = Math.hypot(vx, vy);
      this.player.setVelocity((vx / len) * speed, (vy / len) * speed);
      if (Math.abs(vx) >= Math.abs(vy) && vx !== 0) {
        this.pDir = 'side';
        this.pFlip = vx < 0;
      } else {
        this.pDir = vy < 0 ? 'up' : 'down';
        this.pFlip = false;
      }
      this.pStep += speed * dt;
    } else {
      this.player.setVelocity(0, 0);
    }

    // Face whoever is talking to you.
    const talker = this.talkingId ? this.npcById.get(this.talkingId) : undefined;
    if (talker && !moving) {
      const a = Math.atan2(talker.y - this.player.y, talker.x - this.player.x);
      if (Math.abs(a) <= Math.PI / 4) [this.pDir, this.pFlip] = ['side', false];
      else if (Math.abs(a) >= (3 * Math.PI) / 4) [this.pDir, this.pFlip] = ['side', true];
      else [this.pDir, this.pFlip] = [a > 0 ? 'down' : 'up', false];
    }

    const reallyMoving = moving && this.player.body.velocity.lengthSq() > 1;
    const frame = reallyMoving ? WALK_CYCLE[Math.floor(this.pStep / 9) % WALK_CYCLE.length] : 0;
    const key = charKey(this.playerSkin, this.pDir, frame);
    if (this.player.texture.key !== key) {
      this.player.setTexture(key);
      this.alignStandingPlayer();
    }
    this.player.setFlipX(this.pFlip);
    this.player.setDepth(this.player.y);
  }

  // ================================================================== boosters

  /** Seconds between booster spawns today (dagens vri can change it). */
  private boosterInterval(): number {
    return BALANCE.booster.spawnEverySeconds / state.twistValue('boosterSpawn', 1);
  }

  private spawnBooster(): void {
    if (this.floorBoosters.length >= BALANCE.booster.maxOnFloor) return;
    const others = BOOSTER_IDS.filter((b) => b !== 'pizza');
    const id: BoosterId = Math.random() < 0.1 ? 'pizza' : others[Math.floor(Math.random() * others.length)];
    for (let i = 0; i < 60; i++) {
      const x = Math.round(24 + Math.random() * (WORLD_W - 48));
      const y = Math.round(64 + Math.random() * (WORLD_H - 80));
      if (!feetFree(x, y, this.spawnBlockers, 8)) continue;
      if (Math.hypot(x - this.player.x, y - this.player.y) < 110) continue;
      if (this.floorBoosters.some((b) => Math.hypot(b.x - x, b.y - y) < 70)) continue;
      if (this.npcs.some((n) => Math.hypot(n.x - x, n.y - y) < 30)) continue;
      this.addFloorBooster(id, x, y);
      return;
    }
  }

  private addFloorBooster(id: BoosterId, x: number, y: number): void {
    const color = id === 'pizza' ? COLORS.warn : COLORS.accent;
    const shadow = this.add.ellipse(x, y - 2, 18, 6, 0x000000, 0.35).setDepth(y - 1);
    const glow = this.add.ellipse(x, y - 2, 30, 12, color, 0.22).setDepth(y - 1.5);
    const icon = this.add.image(x, y - 16, boosterKey(id)).setDepth(y).setScale(0);
    this.tweens.add({ targets: icon, scale: 1, duration: 300, ease: 'Back.Out' });
    this.tweens.add({ targets: icon, y: y - 21, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    this.tweens.add({ targets: glow, scaleX: 1.25, scaleY: 1.25, alpha: 0.08, duration: 700, yoyo: true, repeat: -1 });
    this.floorBoosters.push({ id, x, y, icon, shadow, glow });
  }

  private updateBoosters(dt: number): void {
    this.boosterTimer -= dt;
    if (this.boosterTimer <= 0) {
      this.boosterTimer = this.boosterInterval();
      this.spawnBooster();
    }
    if (this.hideState !== 'none') return;
    for (let i = this.floorBoosters.length - 1; i >= 0; i--) {
      const b = this.floorBoosters[i];
      if (Math.hypot(b.x - this.player.x, b.y - this.player.y) > PICKUP_RANGE) continue;
      this.floorBoosters.splice(i, 1);
      this.tweens.killTweensOf([b.icon, b.glow]);
      b.shadow.destroy();
      b.glow.destroy();
      this.tweens.add({
        targets: b.icon,
        y: b.icon.y - 18,
        scale: 1.6,
        alpha: 0,
        duration: 260,
        onComplete: () => b.icon.destroy(),
      });
      state.applyBooster(b.id);
    }
  }

  // ================================================================== events / visuals

  private onRandomEvent(id: RandomEventId): void {
    if (id === 'scope-change') this.cameras.main.shake(380, 0.007);
    if (id === 'build-broken') this.cameras.main.flash(160, 120, 20, 30);
  }

  private updateVisuals(dt: number): void {
    const broken = state.isBuildBroken();
    const blink = Math.floor(this.clock * 4) % 2 === 0;
    if (broken) {
      for (const s of this.screens) s.setTintFill(blink ? 0xff3344 : 0x7a1020);
      this.brokenShown = true;
    } else if (this.brokenShown) {
      for (const s of this.screens) s.clearTint();
      this.brokenShown = false;
    }

    this.ledTimer -= dt;
    if (broken) {
      for (const led of this.rackLeds) led.setFillStyle(blink ? COLORS.bad : 0x4a1018);
    } else if (this.ledTimer <= 0) {
      this.ledTimer = 0.12;
      for (const led of this.rackLeds) {
        if (Math.random() < 0.3) led.setFillStyle(Math.random() < 0.75 ? COLORS.good : Math.random() < 0.5 ? 0x2a5a30 : COLORS.warn);
      }
    }

    const visit = state.isEventActive('customer-visit');
    this.visitTint.setVisible(visit);
    if (visit) this.visitTint.setAlpha(0.06 + Math.sin(this.clock * 3) * 0.025);

    const hp = state.hasBooster('headphones') && this.hideState !== 'hidden';
    this.headphones.setVisible(hp);
    if (hp) {
      const y = characterTopY(this.player) + 6;
      this.headphones.setPosition(Math.round(this.player.x), Math.round(y)).setDepth(this.player.depth + 0.1);
    }

    // Speech bubble over whoever is talking.
    const talker = this.talkingId ? this.npcById.get(this.talkingId) : undefined;
    this.talkBubble.setVisible(!!talker);
    if (talker) {
      this.talkBubble.setPosition(Math.round(talker.x), Math.round(characterTopY(talker.sprite) - 15));
      this.talkText.setText('.'.repeat(1 + (Math.floor(this.clock * 4) % 3)).padEnd(3, ' '));
    }
  }

  private drawCones(): void {
    const g = this.cones;
    g.clear();
    if (!state.day) return;
    const detectable = this.grace <= 0 && !state.isUntouchable();
    for (const npc of this.npcs) {
      const r = state.fovRadius(npc.id);
      const half = (state.fovAngleDeg(npc.id) / 2) * DEG;
      const rays = Math.max(8, Math.ceil((half * 2) / (3 * DEG)));
      const pts: Phaser.Types.Math.Vector2Like[] = [{ x: npc.eyeX, y: npc.eyeY }];
      for (let i = 0; i <= rays; i++) {
        const a = npc.facing - half + (i * half * 2) / rays;
        const d = sightDistance(npc.eyeX, npc.eyeY, a, r);
        pts.push({ x: npc.eyeX + Math.cos(a) * d, y: npc.eyeY + Math.sin(a) * d });
      }
      const canTalk = this.canInterrupt(npc);
      let color: number = COLORS.ink;
      let alpha = 0.075;
      if (canTalk && detectable && npc.playerInView) {
        color = COLORS.bad;
        alpha = 0.26;
      } else if (!canTalk) {
        color = COLORS.accent;
        alpha = 0.035;
      } else if (npc.id === 'thorvald' || npc.id === state.day.watcher) {
        // Thorvald, and today's watcher, stand out: these are the cones to respect.
        color = COLORS.warn;
        alpha = 0.11;
      }
      g.fillStyle(color, alpha);
      g.fillPoints(pts, true);
      if (color === COLORS.bad) {
        g.lineStyle(1, COLORS.bad, 0.55);
        g.strokePoints(pts, true);
      }
    }
  }

  // ================================================================== prompts

  private updatePrompt(): void {
    const d = state.day;
    let text = '';
    let color: string = CSS.ink;
    let quote = '';

    if (d && !d.conversation) {
      if (this.hideState === 'hidden') {
        text = 'SPACE: krabb fram  ·  baren tappes raskere her nede';
        color = CSS.muted;
      } else if (this.hideState === 'entering') {
        text = 'Kryper under pulten …';
        color = CSS.muted;
      } else {
        const s = this.nearestSlot();
        const m = this.nearestMate();
        if (m && (!s || m.dist < s.dist)) {
          const mate = m.mate;
          if (mate.wait > 0) {
            text = `${mate.name} kan hjelpe igjen om ${Math.ceil(mate.wait)} s`;
            color = CSS.muted;
          } else {
            text = `E: ${mate.name} ${mate.def.offer}`;
            color = CSS.good;
          }
        } else if (s?.slot.open) {
          const open = s.slot.open;
          const n = open.number;
          if (s.slot.lock > 0) {
            text = `Issue #${n} er låst i ${Math.ceil(s.slot.lock)} s`;
            color = CSS.bad;
          } else if (state.isBuildBroken()) {
            text = `Bygget feiler – #${n} må vente`;
            color = CSS.bad;
          } else {
            text = `E: ta issue #${n} – ${MINIGAMES[open.key].title}`;
            color = CSS.warn;
            if (open.line) quote = `${LORE.people[s.slot.giver].name}: «${open.line}»`;
          }
        } else if (this.nearestDesk() >= 0) {
          text = 'SPACE: gjem deg under pulten';
          color = CSS.muted;
        }
      }
    }

    if (text) {
      if (this.prompt.text !== text) this.prompt.setText(text);
      // setColor re-renders the text, so only call it when the colour changes.
      if (this.prompt.style.color !== color) this.prompt.setColor(color);
      const half = this.prompt.width / 2;
      const x = Phaser.Math.Clamp(Math.round(this.player.x), Math.ceil(half) + 4, WORLD_W - Math.ceil(half) - 4);
      const gap = this.hideState === 'hidden' ? 2 : 5;
      const headY = characterTopY(this.player) - gap;
      const y = Math.max(this.prompt.height + 4, Math.round(headY - (this.hideState === 'entering' ? 10 : 0)));
      this.prompt.setPosition(x, y).setVisible(true);
    } else {
      this.prompt.setVisible(false);
    }

    // What the giver says about the issue, right above the prompt.
    if (quote && this.prompt.visible) {
      if (this.quote.text !== quote) this.quote.setText(quote);
      const half = this.quote.width / 2;
      const x = Phaser.Math.Clamp(this.prompt.x, Math.ceil(half) + 4, WORLD_W - Math.ceil(half) - 4);
      const y = Math.max(this.quote.height + 4, this.prompt.y - this.prompt.height - 2);
      this.quote.setPosition(x, y).setVisible(true);
    } else {
      this.quote.setVisible(false);
    }

    // Name label under the nearest person.
    let label = '';
    let at = { x: 0, y: 0 };
    let bestD = 84;
    const consider = (x: number, y: number, name: () => string): void => {
      const dist = Math.hypot(x - this.player.x, y - this.player.y);
      if (dist >= bestD) return;
      bestD = dist;
      label = name();
      at = { x, y };
    };
    for (const npc of this.npcs) consider(npc.x, npc.y, () => personLabel(npc.id));
    for (const m of this.mates) consider(m.npc.x, m.npc.y, () => `${m.name} (lagkamerat)`);
    if (label && this.hideState !== 'hidden') {
      if (this.nameLabel.text !== label) this.nameLabel.setText(label);
      const half = this.nameLabel.width / 2;
      const x = Phaser.Math.Clamp(Math.round(at.x), Math.ceil(half) + 2, WORLD_W - Math.ceil(half) - 2);
      this.nameLabel.setPosition(x, Math.min(WORLD_H - this.nameLabel.height - 2, Math.round(at.y + 3))).setVisible(true);
    } else {
      this.nameLabel.setVisible(false);
    }
  }

  private floatText(x: number, y: number, text: string, color: string): void {
    const t = termText(this, Math.round(x), Math.round(y), text, 20, color)
      .setOrigin(0.5, 1)
      .setStroke(CSS.bg, 4)
      .setDepth(UI_DEPTH + 6);
    t.x = Phaser.Math.Clamp(t.x, t.width / 2 + 4, WORLD_W - t.width / 2 - 4);
    this.tweens.add({ targets: t, y: t.y - 26, alpha: 0, delay: 600, duration: 900, onComplete: () => t.destroy() });
  }

  // ================================================================== loop

  update(_time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    const d = state.day;
    if (!d || !d.running || state.paused || d.inMinigame) {
      this.player.setVelocity(0, 0);
      return;
    }
    this.clock += dt;
    if (this.grace > 0) this.grace = Math.max(0, this.grace - dt);

    const k = this.keys;
    const inConversation = !!d.conversation;
    if (Phaser.Input.Keyboard.JustDown(k.N) && inConversation) {
      if (state.sayNo() !== 'none') Audio.sfx('blip');
    }
    if (Phaser.Input.Keyboard.JustDown(k.SPACE) && !inConversation) {
      if (this.hideState === 'hidden') this.standUp();
      else if (this.hideState === 'entering') this.cancelHide();
      else {
        const desk = this.nearestDesk();
        if (desk >= 0) this.startHide(desk);
      }
    }
    if (Phaser.Input.Keyboard.JustDown(k.E) && !inConversation && this.hideState === 'none') {
      // E goes to whoever is closest: a teammate who can help, or a person with an issue.
      const s = this.nearestSlot();
      const m = this.nearestMate();
      if (m && (!s || m.dist < s.dist)) {
        this.askMate(m.mate);
      } else if (s) {
        this.tryTakeIssue(s.slot);
        if (state.day?.inMinigame) return;
      }
    }

    const frozen = inConversation || this.hideState !== 'none';
    this.updatePlayer(dt, frozen);
    this.updateHide(dt);

    for (const npc of this.npcs) npc.update(dt);
    this.updateMates(dt);
    // Keep the talker looking at the player.
    if (this.talkingId) this.npcById.get(this.talkingId)?.setLookAt({ x: this.player.x, y: this.player.y });

    this.updateDetection(dt);
    this.updateIssues(dt);
    this.updateBoosters(dt);
    this.updateVisuals(dt);
    this.drawCones();
    this.updatePrompt();
  }
}
