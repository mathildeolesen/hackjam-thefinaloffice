// Office floor plan and geometry helpers. Pure data: no Phaser imports, so it
// can be checked outside the game. All coordinates are office-world pixels:
// (0,0) is the top-left of LAYOUT.office, the world is 960 x 456.
// Character positions are FEET positions (bottom-centre of the sprite).

import type { NpcId, PersonId } from '../core/types';

export const WORLD_W = 960;
export const WORLD_H = 456;
/** Height of the top outer wall (cap + face) in world px. */
export const TOP_WALL_H = 44;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Pt {
  x: number;
  y: number;
}

export const rect = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });

// ------------------------------------------------------------------ walls

/** Solid walls: collide and block sight. */
export const SOLID_WALLS: Rect[] = [
  rect(0, 0, WORLD_W, TOP_WALL_H), // top
  rect(0, 0, 8, WORLD_H), // left
  rect(952, 0, 8, WORLD_H), // right
  rect(0, 448, WORLD_W, 8), // bottom
  // Meeting room (top left), door 150..206 in the bottom wall.
  rect(236, TOP_WALL_H, 10, 152),
  rect(0, 186, 150, 10),
  rect(206, 186, 40, 10),
  // Kitchen partition.
  rect(222, 364, 8, 84),
];

/** Glass walls of Thorvald's office: collide, but he sees right through them. */
export const GLASS_WALLS: Rect[] = [
  rect(750, TOP_WALL_H, 8, 146), // left
  rect(750, 182, 40, 8), // bottom left of the door
  rect(846, 182, 106, 8), // bottom right of the door
];

// ------------------------------------------------------------------ rooms (floors)

export const ROOMS = {
  meeting: rect(8, TOP_WALL_H, 228, 142),
  boss: rect(758, TOP_WALL_H, 194, 138),
  kitchen: rect(8, 290, 214, 158),
};

// ------------------------------------------------------------------ furniture

export interface DeskDef {
  x: number;
  y: number;
  /** 56 for normal desks, 80 for the boss desk. */
  w: number;
  boss?: boolean;
}

export const DESK_H = 44;

export const DESKS: DeskDef[] = [
  { x: 290, y: 232, w: 56 },
  { x: 346, y: 232, w: 56 }, // the player's desk
  { x: 290, y: 344, w: 56 }, // tech lead
  { x: 346, y: 344, w: 56 },
  { x: 516, y: 232, w: 56 }, // other project
  { x: 572, y: 232, w: 56 },
  { x: 516, y: 344, w: 56 },
  { x: 572, y: 344, w: 56 },
  { x: 800, y: 250, w: 56 },
  { x: 856, y: 250, w: 56 },
  { x: 830, y: 78, w: 80, boss: true },
];

/** Index of the player's own desk in DESKS. */
export const PLAYER_DESK = 1;

/** Collision box of a desk (the very top strip is left free so heads can overlap it). */
export function deskCollider(d: DeskDef): Rect {
  return rect(d.x, d.y + 6, d.w, DESK_H - 6);
}

export const MEETING_TABLE = rect(46, 96, 140, 44);
export const KITCHEN_COUNTER = rect(8, 296, 34, 152);
export const KITCHEN_TABLE = rect(92, 382, 40, 24);
export const SOFA = rect(560, 52, 96, 32);
export const WATER_COOLER: Pt = { x: 712, y: 306 };
/** Two racks in the bottom-right corner; this is the area they stand in. */
export const SERVER_RACKS = rect(866, 378, 84, 70);

/** Plants: feet positions. */
export const PLANTS: Pt[] = [
  { x: 22, y: 70 },
  { x: 262, y: 64 },
  { x: 520, y: 64 },
  { x: 736, y: 64 },
  { x: 938, y: 64 },
  { x: 938, y: 214 },
  { x: 205, y: 438 },
];

/** Wall-mounted things (drawn on the face of the top wall). */
export const WHITEBOARD = rect(318, 4, 180, 38);
export const POSTER = rect(574, 8, 108, 30);
export const MEETING_TV = rect(62, 6, 124, 34);
export const BOSS_PLAQUE = rect(776, 10, 120, 26);

// ------------------------------------------------------------------ colliders

export function colliders(): Rect[] {
  const out: Rect[] = [...SOLID_WALLS, ...GLASS_WALLS];
  for (const d of DESKS) out.push(deskCollider(d));
  out.push(
    rect(MEETING_TABLE.x, MEETING_TABLE.y + 6, MEETING_TABLE.w, MEETING_TABLE.h - 6),
    KITCHEN_COUNTER,
    KITCHEN_TABLE,
    rect(SOFA.x, SOFA.y + 6, SOFA.w, SOFA.h - 6),
    rect(WATER_COOLER.x - 8, WATER_COOLER.y - 10, 16, 10),
    rect(SERVER_RACKS.x, SERVER_RACKS.y + 26, SERVER_RACKS.w, SERVER_RACKS.h - 26),
  );
  for (const p of PLANTS) out.push(rect(p.x - 8, p.y - 8, 16, 8));
  return out;
}

// ------------------------------------------------------------------ people

export interface NpcHome {
  x: number;
  y: number;
  /** Default facing in degrees (0 = right, 90 = down). */
  facing: number;
  /** Sits at a desk/table (chair drawn under them). */
  seated?: boolean;
}

export const NPC_HOMES: Record<NpcId, NpcHome> = {
  techlead: { x: 318, y: 402, facing: -90, seated: true },
  pm: { x: 415, y: 122, facing: 90 },
  customer: { x: 212, y: 130, facing: 150, seated: true },
  chatty: { x: 120, y: 342, facing: 0 },
  otherproject: { x: 544, y: 290, facing: -90, seated: true },
  hr: { x: 690, y: 342, facing: 180 },
};

export const PLAYER_START: Pt = { x: 374, y: 292 };

/**
 * Where the two consultants you did not pick sit: the desk next to yours, and
 * the one beside the other project.
 */
export const TEAMMATE_HOMES: NpcHome[] = [
  { x: 318, y: 290, facing: -90, seated: true },
  { x: 600, y: 290, facing: -90, seated: true },
];

export interface RoutePoint extends Pt {
  /** Seconds Thorvald stops here and looks around. */
  pause?: number;
}

/** Thorvald's patrol, looped. Starts in his glass office. */
export const THORVALD_ROUTE: RoutePoint[] = [
  { x: 800, y: 140, pause: 2.5 },
  { x: 818, y: 140 },
  { x: 818, y: 220 },
  { x: 680, y: 220 },
  { x: 460, y: 220 },
  { x: 460, y: 320, pause: 1.6 },
  { x: 250, y: 320 },
  { x: 150, y: 330, pause: 2.2 },
  { x: 250, y: 330 },
  { x: 250, y: 428 },
  { x: 460, y: 428 },
  { x: 760, y: 428, pause: 1.2 },
  { x: 760, y: 220 },
  { x: 818, y: 220 },
  { x: 818, y: 140 },
];

export const PERSON_IDS: PersonId[] = ['techlead', 'pm', 'customer', 'chatty', 'otherproject', 'hr', 'thorvald'];

// ------------------------------------------------------------------ geometry

export function pointInRect(x: number, y: number, r: Rect, pad = 0): boolean {
  return x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;
}

/** Distance from a point to a rectangle (0 inside). */
export function distToRect(x: number, y: number, r: Rect): number {
  const dx = Math.max(r.x - x, 0, x - (r.x + r.w));
  const dy = Math.max(r.y - y, 0, y - (r.y + r.h));
  return Math.hypot(dx, dy);
}

/** Feet footprint of a walker at (x, y) (matches the player's physics body). */
export function footprint(x: number, y: number): Rect {
  return rect(x - 8, y - 10, 16, 10);
}

function rectsOverlap(a: Rect, b: Rect, pad = 0): boolean {
  return a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;
}

/** True if a walker standing at (x, y) touches none of the rectangles (with extra padding). */
export function feetFree(x: number, y: number, blockers: Rect[], pad = 2): boolean {
  if (x < 8 || x > WORLD_W - 8 || y < TOP_WALL_H + 10 || y > WORLD_H - 8) return false;
  const f = footprint(x, y);
  return !blockers.some((b) => rectsOverlap(f, b, pad));
}

/** True if a walker can move in a straight line from a to b without touching any blocker. */
export function pathFree(a: Pt, b: Pt, blockers: Rect[], pad = 2): boolean {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const steps = Math.max(1, Math.ceil(len / 4));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (!feetFree(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, blockers, pad)) return false;
  }
  return true;
}

/**
 * Distance along a ray (unit direction dx, dy) from (ox, oy) to the first hit
 * with rectangle r, or Infinity if it misses. 0 if the origin is inside.
 */
export function rayRect(ox: number, oy: number, dx: number, dy: number, r: Rect): number {
  let tmin = -Infinity;
  let tmax = Infinity;
  if (Math.abs(dx) < 1e-9) {
    if (ox < r.x || ox > r.x + r.w) return Infinity;
  } else {
    const t1 = (r.x - ox) / dx;
    const t2 = (r.x + r.w - ox) / dx;
    tmin = Math.max(tmin, Math.min(t1, t2));
    tmax = Math.min(tmax, Math.max(t1, t2));
  }
  if (Math.abs(dy) < 1e-9) {
    if (oy < r.y || oy > r.y + r.h) return Infinity;
  } else {
    const t1 = (r.y - oy) / dy;
    const t2 = (r.y + r.h - oy) / dy;
    tmin = Math.max(tmin, Math.min(t1, t2));
    tmax = Math.min(tmax, Math.max(t1, t2));
  }
  if (tmax < Math.max(tmin, 0)) return Infinity;
  return Math.max(tmin, 0);
}

/** Distance a sight ray travels before a solid wall stops it (capped at maxDist). */
export function sightDistance(ox: number, oy: number, angle: number, maxDist: number): number {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let best = maxDist;
  for (const w of SOLID_WALLS) {
    const t = rayRect(ox, oy, dx, dy, w);
    if (t < best) best = t;
  }
  return best;
}

/** Smallest signed difference between two angles (radians), in -PI..PI. */
export function angleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
