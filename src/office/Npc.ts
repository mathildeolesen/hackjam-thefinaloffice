// One office person: sprite, facing / view direction and a small brain.
// Colleagues stay near their spot, glance around and sometimes stretch their
// legs; Thorvald patrols a fixed route through the office.

import Phaser from 'phaser';
import type { PersonId } from '../core/types';
import { WALK_CYCLE, alignCharacterFeet, charKey, type Dir } from './textures';
import { angleDiff, pathFree, type NpcHome, type Pt, type Rect, type RoutePoint } from './layout';

const DEG = Math.PI / 180;
const TURN_SPEED = 4.2; // rad/s
const WANDER_SPEED = 42;

type Mode = 'home' | 'out' | 'away' | 'back';

export class Npc<Id extends string = PersonId> {
  readonly id: Id;
  readonly sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  /** Current facing in radians (0 = right, PI/2 = down). */
  facing: number;
  /** Sight alert: grows while the player is in view, conversation at ~0.4 s. */
  alert = 0;
  /** Seconds before this person may interrupt again. */
  cooldown = 0;
  /** In a conversation with the player. */
  talking = false;
  /** Player is inside the view cone this frame (any reason). */
  playerInView = false;
  /** Time of the last "seen" sound, to avoid spamming it. */
  lastSpotSfx = -99;

  private readonly skin: string;
  private readonly home: NpcHome | null;
  private readonly route: RoutePoint[] | null;
  private readonly blockers: Rect[];
  private targetFacing: number;
  private lookTimer: number;
  private mode: Mode = 'home';
  private walkTarget: Pt | null = null;
  private awayTimer = 0;
  private routeIdx = 0;
  private routePause = 0;
  private speed: number;
  private stepDist = 0;
  private moving = false;
  private lookAt: Pt | null = null;

  constructor(
    scene: Phaser.Scene,
    id: Id,
    /** `skin` defaults to the office person's own sprite; teammates pass a player skin. */
    start: { home?: NpcHome; route?: RoutePoint[]; speed?: number; skin?: string },
    blockers: Rect[],
  ) {
    this.id = id;
    this.skin = start.skin ?? `np-${id}`;
    this.home = start.home ?? null;
    this.route = start.route ?? null;
    this.blockers = blockers;
    this.speed = start.speed ?? WANDER_SPEED;
    const p = this.home ?? this.route![0];
    this.x = p.x;
    this.y = p.y;
    this.facing = (this.home ? this.home.facing : 90) * DEG;
    this.targetFacing = this.facing;
    this.lookTimer = 1 + Math.random() * 3;
    if (this.route) {
      this.routeIdx = 0;
      this.routePause = this.route[0].pause ?? 0;
    }
    this.sprite = scene.add.image(this.x, this.y, charKey(this.skin, 'down', 0));
    alignCharacterFeet(this.sprite);
    this.syncSprite();
  }

  /** Eye position: the cone starts here. */
  get eyeX(): number {
    return this.x;
  }
  get eyeY(): number {
    return this.y - 16;
  }

  /** Turn to and keep looking at a point (null to stop). */
  setLookAt(p: Pt | null): void {
    this.lookAt = p;
  }

  update(dt: number): void {
    this.moving = false;
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);

    if (this.talking || this.lookAt) {
      if (this.lookAt) this.targetFacing = Math.atan2(this.lookAt.y - 16 - this.eyeY, this.lookAt.x - this.x);
    } else if (this.route) {
      this.updatePatrol(dt);
    } else {
      this.updateWander(dt);
    }

    // Smooth turn towards the target facing.
    const d = angleDiff(this.targetFacing, this.facing);
    const step = TURN_SPEED * dt;
    this.facing = Math.abs(d) <= step ? this.targetFacing : this.facing + Math.sign(d) * step;
    this.syncSprite();
  }

  private moveTowards(t: Pt, dt: number): boolean {
    const dx = t.x - this.x;
    const dy = t.y - this.y;
    const dist = Math.hypot(dx, dy);
    const step = this.speed * dt;
    if (dist <= step) {
      this.stepDist += dist;
      this.x = t.x;
      this.y = t.y;
      return true;
    }
    this.x += (dx / dist) * step;
    this.y += (dy / dist) * step;
    this.stepDist += step;
    this.targetFacing = Math.atan2(dy, dx);
    this.moving = true;
    return false;
  }

  private glance(base: number, spreadDeg: number[]): void {
    const pick = spreadDeg[Math.floor(Math.random() * spreadDeg.length)];
    this.targetFacing = base + pick * DEG;
  }

  private updatePatrol(dt: number): void {
    const route = this.route!;
    if (this.routePause > 0) {
      this.routePause -= dt;
      this.lookTimer -= dt;
      if (this.lookTimer <= 0) {
        this.lookTimer = 0.7 + Math.random() * 0.6;
        this.targetFacing = Math.random() * Math.PI * 2;
      }
      return;
    }
    const next = route[(this.routeIdx + 1) % route.length];
    if (this.moveTowards(next, dt)) {
      this.routeIdx = (this.routeIdx + 1) % route.length;
      this.routePause = next.pause ?? 0;
      this.lookTimer = 0.3;
    }
  }

  private updateWander(dt: number): void {
    const home = this.home!;
    switch (this.mode) {
      case 'home': {
        this.lookTimer -= dt;
        if (this.lookTimer > 0) return;
        this.lookTimer = 2.2 + Math.random() * 3;
        if (Math.random() < 0.22) {
          const t = this.pickWanderTarget();
          if (t) {
            this.walkTarget = t;
            this.mode = 'out';
            return;
          }
        }
        this.glance(home.facing * DEG, [-110, -60, -30, 0, 0, 30, 60, 110, 180]);
        return;
      }
      case 'out':
        if (this.moveTowards(this.walkTarget!, dt)) {
          this.mode = 'away';
          this.awayTimer = 1.5 + Math.random() * 2;
          this.lookTimer = 0.5;
        }
        return;
      case 'away':
        this.awayTimer -= dt;
        this.lookTimer -= dt;
        if (this.lookTimer <= 0) {
          this.lookTimer = 0.8 + Math.random();
          this.targetFacing = Math.random() * Math.PI * 2;
        }
        if (this.awayTimer <= 0) this.mode = 'back';
        return;
      case 'back':
        if (this.moveTowards(home, dt)) {
          this.mode = 'home';
          this.targetFacing = home.facing * DEG;
          this.lookTimer = 2 + Math.random() * 2;
        }
        return;
    }
  }

  private pickWanderTarget(): Pt | null {
    const home = this.home!;
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 30 + Math.random() * 50;
      const t = { x: Math.round(home.x + Math.cos(a) * r), y: Math.round(home.y + Math.sin(a) * r) };
      if (pathFree(home, t, this.blockers, 2)) return t;
    }
    return null;
  }

  private dir(): { dir: Dir; flip: boolean } {
    const a = Phaser.Math.Angle.Wrap(this.facing);
    if (a > -Math.PI / 4 && a <= Math.PI / 4) return { dir: 'side', flip: false };
    if (a > Math.PI / 4 && a <= (3 * Math.PI) / 4) return { dir: 'down', flip: false };
    if (a > (-3 * Math.PI) / 4 && a <= -Math.PI / 4) return { dir: 'up', flip: false };
    return { dir: 'side', flip: true };
  }

  private syncSprite(): void {
    const { dir, flip } = this.dir();
    const frame = this.moving ? WALK_CYCLE[Math.floor(this.stepDist / 7) % WALK_CYCLE.length] : 0;
    const key = charKey(this.skin, dir, frame);
    if (this.sprite.texture.key !== key) {
      this.sprite.setTexture(key);
      alignCharacterFeet(this.sprite);
    }
    this.sprite.setFlipX(flip);
    this.sprite.setPosition(Math.round(this.x), Math.round(this.y));
    this.sprite.setDepth(this.y);
  }
}
