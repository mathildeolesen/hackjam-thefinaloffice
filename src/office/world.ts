// Builds the static office: floors, walls, furniture and wall decorations.
// Returns the objects the scene animates later (monitor screens, rack LEDs).

import Phaser from 'phaser';
import { COLORS } from '../ui/theme';
import { pixelText, termText } from '../ui/theme';
import { PX, deskKey } from './textures';
import {
  BOSS_PLAQUE,
  DESKS,
  DESK_H,
  GLASS_WALLS,
  KITCHEN_COUNTER,
  KITCHEN_TABLE,
  MEETING_TABLE,
  MEETING_TV,
  NPC_HOMES,
  PLANTS,
  POSTER,
  ROOMS,
  SERVER_RACKS,
  SOFA,
  SOLID_WALLS,
  TOP_WALL_H,
  WATER_COOLER,
  WHITEBOARD,
  WORLD_H,
  WORLD_W,
  type DeskDef,
  type Rect,
} from './layout';

export interface OfficeWorld {
  screens: Phaser.GameObjects.Image[];
  rackLeds: Phaser.GameObjects.Rectangle[];
  /** Depth of each desk in DESKS order (used to tuck the hiding player under it). */
  deskDepth: number[];
}

const WALL_CAP = 0x1a1929;
const WALL_FACE = COLORS.wall;
const WALL_LINE = 0x2e2d48;

function floor(scene: Phaser.Scene, r: Rect, key: string, depth: number): void {
  scene.add.tileSprite(r.x, r.y, r.w, r.h, key).setOrigin(0, 0).setDepth(depth);
}

function drawWalls(scene: Phaser.Scene): void {
  // Top outer wall with a face (3/4 view).
  const top = scene.add.graphics().setDepth(-5);
  top.fillStyle(WALL_CAP, 1).fillRect(0, 0, WORLD_W, 8);
  top.fillStyle(WALL_FACE, 1).fillRect(0, 8, WORLD_W, TOP_WALL_H - 12);
  top.fillStyle(0x34334f, 1).fillRect(0, 8, WORLD_W, 2);
  top.fillStyle(WALL_LINE, 1);
  for (let x = 24; x < WORLD_W; x += 48) top.fillRect(x, 10, 2, TOP_WALL_H - 14);
  top.fillStyle(0x17161f, 1).fillRect(0, TOP_WALL_H - 4, WORLD_W, 4);

  for (const w of SOLID_WALLS) {
    if (w.y === 0 && w.h === TOP_WALL_H) continue; // the top wall, drawn above
    const g = scene.add.graphics();
    const horizontal = w.w > w.h;
    if (horizontal) {
      g.fillStyle(0x34334f, 1).fillRect(w.x, w.y, w.w, 4);
      g.fillStyle(WALL_FACE, 1).fillRect(w.x, w.y + 4, w.w, w.h - 4);
      g.fillStyle(0x17161f, 1).fillRect(w.x, w.y + w.h - 2, w.w, 2);
      g.setDepth(w.y + w.h);
    } else {
      g.fillStyle(WALL_LINE, 1).fillRect(w.x, w.y, w.w, w.h);
      g.fillStyle(0x3a3958, 1).fillRect(w.x, w.y, w.w, 2);
      g.fillStyle(WALL_CAP, 1).fillRect(w.x, w.y, 1, w.h).fillRect(w.x + w.w - 1, w.y, 1, w.h);
      // Outer walls stay under everything, interior walls under people.
      g.setDepth(w.x <= 0 || w.x >= WORLD_W - 8 ? -5 : w.y + 2);
    }
  }

  for (const w of GLASS_WALLS) {
    const g = scene.add.graphics();
    g.fillStyle(0x9fd8ff, 0.16).fillRect(w.x, w.y, w.w, w.h);
    g.lineStyle(1, 0xc7e8ff, 0.55).strokeRect(w.x + 0.5, w.y + 0.5, w.w - 1, w.h - 1);
    g.fillStyle(0xffffff, 0.35);
    if (w.w > w.h) {
      for (let x = w.x + 6; x < w.x + w.w - 6; x += 22) g.fillRect(x, w.y + 2, 6, 1);
      g.setDepth(w.y + w.h);
    } else {
      for (let y = w.y + 8; y < w.y + w.h - 8; y += 26) g.fillRect(w.x + 3, y, 1, 8);
      g.setDepth(w.y + 2);
    }
  }
}

function strike(scene: Phaser.Scene, t: Phaser.GameObjects.Text, color: number): void {
  scene.add
    .rectangle(t.x - 1, t.y + Math.round(t.height / 2) - 1, t.width + 2, 2, color)
    .setOrigin(0, 0)
    .setDepth(-2);
}

function drawWallDecor(scene: Phaser.Scene): void {
  // Whiteboard: the version history of the project, in marker.
  const wb = WHITEBOARD;
  const g = scene.add.graphics().setDepth(-4);
  g.fillStyle(0x9aa0b8, 1).fillRect(wb.x, wb.y, wb.w, wb.h);
  g.fillStyle(0xf1f3f6, 1).fillRect(wb.x + 2, wb.y + 2, wb.w - 4, wb.h - 6);
  g.fillStyle(0x6a6f88, 1).fillRect(wb.x + 10, wb.y + wb.h - 4, wb.w - 20, 3);
  g.fillStyle(0xff5a5f, 1).fillRect(wb.x + 20, wb.y + wb.h - 5, 8, 2);
  g.fillStyle(0x3a7bd5, 1).fillRect(wb.x + 32, wb.y + wb.h - 5, 8, 2);
  g.fillStyle(0xffc857, 1).fillRect(wb.x + wb.w - 20, wb.y + 4, 14, 12); // post-it
  const l1 = pixelText(scene, wb.x + 8, wb.y + 5, 'final', 8, '#8a8f9f').setDepth(-3);
  const l2 = pixelText(scene, wb.x + 8, wb.y + 15, 'final_v2', 8, '#8a8f9f').setDepth(-3);
  pixelText(scene, wb.x + 8, wb.y + 25, 'final_v2_FINAL', 8, '#c0392b').setDepth(-3);
  pixelText(scene, wb.x + 128, wb.y + 25, '?', 8, '#3a7bd5').setDepth(-3);
  strike(scene, l1, 0x5a5f70);
  strike(scene, l2, 0x5a5f70);
  pixelText(scene, wb.x + wb.w - 18, wb.y + 6, '!!', 8, '#7a4a00').setDepth(-3);

  // Motivational poster.
  const p = POSTER;
  const pg = scene.add.graphics().setDepth(-4);
  pg.fillStyle(0x0d0e17, 1).fillRect(p.x, p.y, p.w, p.h);
  pg.lineStyle(2, 0xffc857, 1).strokeRect(p.x + 1, p.y + 1, p.w - 2, p.h - 2);
  pixelText(scene, p.x + p.w / 2, p.y + 5, 'FERDIG', 8, '#ffc857').setOrigin(0.5, 0).setDepth(-3);
  pixelText(scene, p.x + p.w / 2, p.y + 17, '> FINAL', 8, '#f4efe1').setOrigin(0.5, 0).setDepth(-3);

  // Meeting room TV: the customer's favourite deck.
  const tv = MEETING_TV;
  const tg = scene.add.graphics().setDepth(-4);
  tg.fillStyle(0x0b0b10, 1).fillRect(tv.x, tv.y, tv.w, tv.h);
  tg.fillStyle(0x1f3a5f, 1).fillRect(tv.x + 3, tv.y + 3, tv.w - 6, tv.h - 6);
  termText(scene, tv.x + tv.w / 2, tv.y + 2, 'final_v2.pptx', 16, '#f4efe1').setOrigin(0.5, 0).setDepth(-3);
  termText(scene, tv.x + tv.w / 2, tv.y + 15, 'lysbilde 1 av 87', 16, '#9aa0b8').setOrigin(0.5, 0).setDepth(-3);

  // Thorvald's plaque.
  const b = BOSS_PLAQUE;
  const bg = scene.add.graphics().setDepth(-4);
  bg.fillStyle(0x6b4a1a, 1).fillRect(b.x, b.y, b.w, b.h);
  bg.fillStyle(0xd4af37, 1).fillRect(b.x + 2, b.y + 2, b.w - 4, b.h - 4);
  pixelText(scene, b.x + b.w / 2, b.y + 9, 'ÅRETS SJEF', 8, '#3a2a08').setOrigin(0.5, 0).setDepth(-3);
}

function addDesk(scene: Phaser.Scene, d: DeskDef, idx: number, screens: Phaser.GameObjects.Image[]): number {
  const depth = d.y + DESK_H;
  scene.add.image(d.x, d.y, deskKey(d.w, !!d.boss)).setOrigin(0, 0).setDepth(depth);
  const cx = d.x + d.w / 2;
  const monitorXs = d.boss ? [cx - 16, cx + 16] : [cx];
  monitorXs.forEach((mx, i) => {
    scene.add
      .image(mx, d.y + 10, 'of-monitor')
      .setOrigin(0.5, 1)
      .setDepth(depth + 0.1);
    const s = scene.add
      .image(mx - 12, d.y - 12, `of-screen-${(idx + i) % 3}`)
      .setOrigin(0, 0)
      .setDepth(depth + 0.2);
    screens.push(s);
  });
  if (d.boss) {
    scene.add.image(cx, d.y - 2, 'of-chair').setDepth(d.y - 1);
  } else {
    scene.add.image(cx, d.y + DESK_H + 8, 'of-chair').setDepth(depth + 1);
  }
  return depth;
}

export function buildWorld(scene: Phaser.Scene): OfficeWorld {
  const screens: Phaser.GameObjects.Image[] = [];
  const rackLeds: Phaser.GameObjects.Rectangle[] = [];

  // Floors
  floor(scene, { x: 0, y: 0, w: WORLD_W, h: WORLD_H }, 'of-floor', -100);
  floor(scene, ROOMS.meeting, 'of-floor-meeting', -99);
  floor(scene, ROOMS.boss, 'of-floor-boss', -99);
  floor(scene, ROOMS.kitchen, 'of-floor-kitchen', -99);
  // Rug in the "standup corner" in front of the whiteboard.
  scene.add.rectangle(330, 66, 160, 80, 0x46445e, 1).setOrigin(0, 0).setDepth(-98);
  scene.add.rectangle(334, 70, 152, 72, 0x3f3d55, 1).setOrigin(0, 0).setDepth(-98);

  drawWalls(scene);
  drawWallDecor(scene);

  // Desks, monitors, chairs.
  const deskDepth = DESKS.map((d, i) => addDesk(scene, d, i, screens));

  // Meeting room.
  scene.add.image(MEETING_TABLE.x, MEETING_TABLE.y, 'of-meeting-table').setOrigin(0, 0).setDepth(MEETING_TABLE.y + MEETING_TABLE.h);
  for (const x of [80, 116, 152]) scene.add.image(x, MEETING_TABLE.y - 4, 'of-chair').setDepth(MEETING_TABLE.y - 2);
  const c = NPC_HOMES.customer;
  scene.add.image(c.x, c.y - 10, 'of-chair').setDepth(c.y - 12);

  // Kitchen.
  const k = KITCHEN_COUNTER;
  const kg = scene.add.graphics().setDepth(k.y + 2);
  kg.fillStyle(0x6b6d7a, 1).fillRect(k.x, k.y, k.w, k.h);
  kg.fillStyle(0x8d8f9c, 1).fillRect(k.x, k.y, k.w - 4, k.h - 2);
  kg.fillStyle(0xa4a6b2, 1).fillRect(k.x, k.y, k.w - 4, 2);
  scene.add.image(k.x, k.y + 38, 'of-fridge').setOrigin(0, 1).setDepth(k.y + 38);
  scene.add.image(k.x + 15, k.y + 80, 'of-coffee-machine').setOrigin(0.5, 1).setDepth(k.y + 80);
  scene.add.image(k.x + 15, k.y + 120, 'of-sink').setDepth(k.y + 126);
  scene.add
    .image(KITCHEN_TABLE.x + KITCHEN_TABLE.w / 2, KITCHEN_TABLE.y + KITCHEN_TABLE.h, 'of-kitchen-table')
    .setOrigin(0.5, 1)
    .setDepth(KITCHEN_TABLE.y + KITCHEN_TABLE.h);

  // Lounge + water cooler.
  scene.add.image(SOFA.x, SOFA.y, 'of-sofa').setOrigin(0, 0).setDepth(SOFA.y + SOFA.h);
  scene.add.image(WATER_COOLER.x, WATER_COOLER.y + 2, 'of-water-cooler').setOrigin(0.5, 1).setDepth(WATER_COOLER.y);

  // Plants.
  for (const p of PLANTS) scene.add.image(p.x, p.y + 2, 'of-plant').setOrigin(0.5, 1).setDepth(p.y);

  // Server racks with blinking LEDs.
  const r = SERVER_RACKS;
  const rackDepth = r.y + r.h;
  for (const rx of [r.x + 1, r.x + 43]) {
    scene.add.image(rx, r.y, 'of-rack').setOrigin(0, 0).setDepth(rackDepth);
    for (let slot = 0; slot < 8; slot++) {
      const ly = r.y + (2 + slot * 4 + 1) * PX;
      for (const lx of [rx + 26, rx + 31]) {
        rackLeds.push(scene.add.rectangle(lx, ly, 2, 2, COLORS.good).setOrigin(0, 0).setDepth(rackDepth + 0.1));
      }
    }
  }
  pixelText(scene, r.x + r.w / 2, r.y - 10, 'PROD', 8, '#4a4f75').setOrigin(0.5, 0).setDepth(r.y);

  return { screens, rackLeds, deskDepth };
}
