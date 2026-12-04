// Procedural pixel-art textures for the office. Everything is drawn with
// fillRect on a Graphics object at 2x (one logical pixel = 2 screen pixels)
// and baked with generateTexture. Textures are global, so each is made once.

import Phaser from 'phaser';
import { CHARACTERS, CHARACTER_ORDER } from '../data/characters';
import { PEOPLE } from '../data/people';
import { BOOSTERS, BOOSTER_IDS } from '../data/boosters';
import { COLORS } from '../ui/theme';
import type { BoosterId, CharacterId, PersonId } from '../core/types';

export const PX = 2;

type Paint = (x: number, y: number, w: number, h: number, color: number, alpha?: number) => void;

function bake(scene: Phaser.Scene, key: string, w: number, h: number, draw: (p: Paint) => void): void {
  if (scene.textures.exists(key)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const p: Paint = (x, y, ww, hh, color, alpha = 1) => {
    g.fillStyle(color, alpha);
    g.fillRect(x * PX, y * PX, ww * PX, hh * PX);
  };
  draw(p);
  g.generateTexture(key, w * PX, h * PX);
  g.destroy();
}

function shade(color: number, f: number): number {
  const c = Phaser.Display.Color.IntegerToColor(color);
  const k = (v: number) => Phaser.Math.Clamp(Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f)), 0, 255);
  return Phaser.Display.Color.GetColor(k(c.red), k(c.green), k(c.blue));
}

// ------------------------------------------------------------------ characters

export interface Look {
  hair: number;
  skin: number;
  top: number;
  shirt: number;
  pants: number;
  shoes: number;
  glasses: number | null;
  longHair: boolean;
  bald: boolean;
  tie: number | null;
  wide: boolean;
  /** Hoodie: no collar, a pocket instead. */
  hoodie: boolean;
}

/** Logical size of a generated character frame. Feet are at row 23. */
export const CHAR_W = 16;
export const CHAR_H = 26;

type CharacterSprite = Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;

/** Authored frames use two texture pixels per world unit. Generated sprites use one. */
export function alignCharacterFeet(sprite: CharacterSprite, crouching = false): void {
  const authoredHeight = crouching ? 48 : 120;
  const pixelRatio = sprite.height === authoredHeight ? 2 : 1;
  const padding = crouching ? 0 : 5 * pixelRatio;
  sprite.setScale(1 / pixelRatio);
  sprite.setDisplayOrigin(sprite.width / 2, sprite.height - padding);
}

export function characterTopY(sprite: CharacterSprite): number {
  return sprite.y - sprite.displayOriginY * sprite.scaleY;
}

export type Dir = 'down' | 'up' | 'side';
export const WALK_CYCLE = [1, 0, 2, 0];

export function playerLook(id: CharacterId): Look {
  const c = CHARACTERS[id].colors;
  return {
    hair: c.hair,
    skin: c.skin,
    top: c.suit,
    shirt: c.shirt,
    pants: 0x262338,
    shoes: 0x15141c,
    glasses: c.glasses,
    longHair: CHARACTERS[id].longHair,
    bald: false,
    tie: null,
    wide: false,
    hoodie: false,
  };
}

export function personLook(id: PersonId): Look {
  const c = PEOPLE[id].colors;
  const base: Look = {
    hair: c.hair,
    skin: c.skin,
    top: c.top,
    shirt: 0xeae4d8,
    pants: 0x2a2a36,
    shoes: 0x16151d,
    glasses: null,
    longHair: false,
    bald: false,
    tie: null,
    wide: false,
    hoodie: false,
  };
  switch (id) {
    case 'thorvald':
      return { ...base, glasses: 0x1a1a24, wide: true, pants: 0x22222c };
    case 'techlead':
      return { ...base, glasses: 0x111111, hoodie: true };
    case 'pm':
      return { ...base, longHair: true };
    case 'customer':
      return { ...base, tie: 0x3a6ea5, glasses: 0x6a6a6a };
    case 'chatty':
      return { ...base, hoodie: true, pants: 0x3a4a6a };
    case 'otherproject':
      return { ...base, glasses: 0x2a2a2a, hoodie: true };
    case 'hr':
      return { ...base, longHair: true, tie: 0x4fa3c7 /* lanyard */ };
  }
}

/** Sprite skin of a playable consultant (as the player or as a teammate). */
export function playerSkin(id: CharacterId): string {
  return `pl-${id}`;
}

export function charKey(skin: string, dir: Dir, frame: number): string {
  return `of-ch-${skin}-${dir}-${frame}`;
}

export function crouchKey(skin: string): string {
  return `of-ch-${skin}-crouch`;
}

function drawShadow(p: Paint): void {
  p(4, 23, 8, 1, 0x000000, 0.28);
  p(3, 24, 10, 1, 0x000000, 0.28);
  p(4, 25, 8, 1, 0x000000, 0.2);
}

function drawLegsFront(p: Paint, L: Look, frame: number): void {
  // frame 0: standing, 1: left foot forward, 2: right foot forward
  const lLen = frame === 1 ? 3 : 4;
  const rLen = frame === 2 ? 3 : 4;
  p(5, 18, 3, lLen, L.pants);
  p(8, 18, 3, rLen, L.pants);
  p(5, 18 + lLen, 3, 1, L.shoes);
  p(8, 18 + rLen, 3, 1, L.shoes);
}

function drawFrontBack(p: Paint, L: Look, frame: number, back: boolean): void {
  drawShadow(p);
  drawLegsFront(p, L, frame);
  const b = frame === 0 ? 0 : -1; // bob: upper body lifts on steps
  const tx = L.wide ? 3 : 4;
  const tw = L.wide ? 10 : 8;
  // arms (swing a little while walking)
  const la = frame === 1 ? -1 : frame === 2 ? 1 : 0;
  p(tx - 1, 11 + b, 1, 6 + la, L.top);
  p(tx + tw, 11 + b, 1, 6 - la, L.top);
  p(tx - 1, 17 + b + la, 1, 1, L.skin);
  p(tx + tw, 17 + b - la, 1, 1, L.skin);
  // torso
  p(tx, 10 + b, tw, 9, L.top);
  p(tx, 10 + b, tw, 1, shade(L.top, 0.15));
  p(tx, 17 + b, tw, 1, shade(L.top, -0.25));
  if (!back) {
    if (L.hoodie) {
      p(6, 10 + b, 4, 1, shade(L.top, -0.3));
      p(6, 14 + b, 4, 2, shade(L.top, -0.15));
    } else {
      p(7, 10 + b, 2, 3, L.shirt);
      if (L.tie !== null) p(7, 11 + b, 2, L.tie === 0x4fa3c7 ? 3 : 5, L.tie);
      if (L.tie === 0x4fa3c7) p(7, 14 + b, 2, 2, 0xf4efe1); // HR badge
    }
  } else if (L.hoodie) {
    p(5, 10 + b, 6, 2, shade(L.top, -0.2)); // hood
  }
  // neck + head
  p(7, 9 + b, 2, 1, shade(L.skin, -0.15));
  p(5, 3 + b, 6, 7, L.skin);
  if (back) {
    if (L.bald) {
      p(5, 6 + b, 6, 3, L.hair);
      p(4, 5 + b, 1, 3, L.hair);
      p(11, 5 + b, 1, 3, L.hair);
    } else {
      p(5, 2 + b, 6, 8, L.hair);
      p(4, 3 + b, 1, 5, L.hair);
      p(11, 3 + b, 1, 5, L.hair);
      if (L.longHair) p(5, 9 + b, 6, 4, L.hair);
    }
  } else {
    if (L.bald) {
      p(4, 5 + b, 1, 3, L.hair);
      p(11, 5 + b, 1, 3, L.hair);
      p(6, 3 + b, 3, 1, shade(L.skin, 0.25)); // shine
    } else {
      p(5, 2 + b, 6, 2, L.hair);
      p(4, 3 + b, 1, L.longHair ? 9 : 4, L.hair);
      p(11, 3 + b, 1, L.longHair ? 9 : 4, L.hair);
      p(5, 4 + b, 2, 1, L.hair);
      p(9, 4 + b, 2, 1, L.hair);
    }
    // ears
    if (L.bald || !L.longHair) {
      p(4, 6 + b, 1, 2, shade(L.skin, -0.1));
      p(11, 6 + b, 1, 2, shade(L.skin, -0.1));
    }
    // eyes / glasses
    if (L.glasses !== null) {
      p(5, 6 + b, 6, 1, L.glasses);
      p(5, 5 + b, 2, 1, L.glasses);
      p(9, 5 + b, 2, 1, L.glasses);
      p(6, 6 + b, 1, 1, 0xbfe3ff);
      p(9, 6 + b, 1, 1, 0xbfe3ff);
    } else {
      p(6, 6 + b, 1, 1, 0x1a1a22);
      p(9, 6 + b, 1, 1, 0x1a1a22);
    }
    p(7, 8 + b, 2, 1, shade(L.skin, -0.3));
    if (L.bald) p(6, 9 + b, 4, 1, shade(L.hair, 0.1)); // Thorvald's moustache-ish beard line
  }
}

function drawSide(p: Paint, L: Look, frame: number): void {
  // Facing right. Left is the same texture flipped.
  drawShadow(p);
  const b = frame === 0 ? 0 : -1;
  if (frame === 0) {
    p(6, 18, 4, 4, L.pants);
    p(6, 22, 5, 1, L.shoes);
  } else {
    const front = frame === 1 ? 1 : -1;
    p(7 + front, 18, 2, 4, L.pants);
    p(7 + front, 22, 3, 1, L.shoes);
    p(7 - front, 18, 2, 3, shade(L.pants, -0.2));
    p(6 - front, 21, 3, 1, L.shoes);
  }
  const tx = L.wide ? 4 : 5;
  const tw = L.wide ? 8 : 6;
  p(tx, 10 + b, tw, 9, L.top);
  p(tx, 10 + b, tw, 1, shade(L.top, 0.15));
  p(tx, 17 + b, tw, 1, shade(L.top, -0.25));
  if (!L.hoodie) p(tx + tw - 2, 10 + b, 2, 2, L.shirt);
  if (L.tie !== null && !L.hoodie) p(tx + tw - 1, 11 + b, 1, 3, L.tie);
  if (L.wide) p(tx + tw, 13 + b, 1, 4, L.top); // belly
  // arm swings
  const sw = frame === 1 ? 1 : frame === 2 ? -1 : 0;
  p(7 + sw, 11 + b, 2, 6, shade(L.top, -0.12));
  p(7 + sw, 17 + b, 2, 1, L.skin);
  // head
  p(7, 9 + b, 2, 1, shade(L.skin, -0.15));
  p(5, 3 + b, 7, 7, L.skin);
  p(12, 6 + b, 1, 2, L.skin); // nose
  if (L.bald) {
    p(5, 5 + b, 2, 3, L.hair);
    p(8, 3 + b, 3, 1, shade(L.skin, 0.25));
  } else {
    p(5, 2 + b, 7, 2, L.hair);
    p(5, 4 + b, 3, L.longHair ? 8 : 4, L.hair);
    p(4, 3 + b, 1, L.longHair ? 9 : 5, L.hair);
    p(10, 4 + b, 2, 1, L.hair);
  }
  p(7, 6 + b, 1, 2, shade(L.skin, -0.1)); // ear
  if (L.glasses !== null) {
    p(8, 6 + b, 4, 1, L.glasses);
    p(10, 6 + b, 1, 1, 0xbfe3ff);
  } else {
    p(10, 6 + b, 1, 1, 0x1a1a22);
  }
  p(10, 8 + b, 2, 1, shade(L.skin, -0.3));
}

function drawCrouch(p: Paint, L: Look): void {
  // 14 x 12: curled up under the desk, eyes peeking.
  p(2, 10, 10, 2, 0x000000, 0.3);
  p(2, 6, 10, 5, L.top);
  p(3, 8, 3, 3, L.pants);
  p(8, 8, 3, 3, L.pants);
  p(2, 10, 4, 1, L.shoes);
  p(8, 10, 4, 1, L.shoes);
  p(4, 1, 6, 5, L.skin);
  if (L.bald) {
    p(3, 2, 1, 3, L.hair);
    p(10, 2, 1, 3, L.hair);
  } else {
    p(4, 0, 6, 2, L.hair);
    p(3, 1, 1, L.longHair ? 6 : 3, L.hair);
    p(10, 1, 1, L.longHair ? 6 : 3, L.hair);
  }
  p(5, 3, 1, 1, 0xffffff);
  p(8, 3, 1, 1, 0xffffff);
  p(3, 6, 2, 2, L.skin); // hands around the knees
  p(9, 6, 2, 2, L.skin);
}

export function ensureCharacter(scene: Phaser.Scene, skin: string, look: Look): void {
  for (const frame of [0, 1, 2]) {
    bake(scene, charKey(skin, 'down', frame), CHAR_W, CHAR_H, (p) => drawFrontBack(p, look, frame, false));
    bake(scene, charKey(skin, 'up', frame), CHAR_W, CHAR_H, (p) => drawFrontBack(p, look, frame, true));
    bake(scene, charKey(skin, 'side', frame), CHAR_W, CHAR_H, (p) => drawSide(p, look, frame));
  }
  bake(scene, crouchKey(skin), 14, 12, (p) => drawCrouch(p, look));
}

// ------------------------------------------------------------------ floors

export function ensureFloors(scene: Phaser.Scene): void {
  bake(scene, 'of-floor', 16, 16, (p) => {
    p(0, 0, 16, 16, COLORS.floor);
    p(0, 0, 16, 1, 0x35344a);
    p(0, 0, 1, 16, 0x35344a);
    for (const [x, y] of [
      [3, 4],
      [11, 2],
      [7, 9],
      [13, 12],
      [2, 13],
      [9, 6],
    ])
      p(x, y, 1, 1, 0x444359);
    p(5, 11, 1, 1, 0x323146);
    p(12, 7, 1, 1, 0x323146);
  });
  bake(scene, 'of-floor-meeting', 16, 16, (p) => {
    p(0, 0, 16, 16, 0x2f3a4f);
    for (let i = 0; i < 16; i += 4) {
      p(i, i, 2, 2, 0x34405a);
      p((i + 8) % 16, i, 2, 2, 0x2a3447);
    }
  });
  bake(scene, 'of-floor-kitchen', 16, 16, (p) => {
    p(0, 0, 16, 16, 0x4c4a5e);
    p(0, 0, 8, 8, 0x58566c);
    p(8, 8, 8, 8, 0x58566c);
    p(0, 0, 16, 1, 0x3e3c4e);
    p(0, 8, 16, 1, 0x3e3c4e);
    p(0, 0, 1, 16, 0x3e3c4e);
    p(8, 0, 1, 16, 0x3e3c4e);
  });
  bake(scene, 'of-floor-boss', 16, 16, (p) => {
    p(0, 0, 16, 16, 0x5a4636);
    for (let y = 0; y < 16; y += 4) {
      p(0, y, 16, 1, 0x4a392b);
      p((y * 5) % 16, y + 1, 1, 3, 0x4a392b);
    }
    p(3, 2, 3, 1, 0x654f3d);
    p(10, 10, 4, 1, 0x654f3d);
  });
}

// ------------------------------------------------------------------ furniture

export function deskKey(w: number, boss: boolean): string {
  return `of-desk-${w}${boss ? '-boss' : ''}`;
}

/** Desk: top surface rows 0..9, front edge 10..11, open knee space below (semi-transparent shadow). */
export function ensureDesk(scene: Phaser.Scene, w: number, boss: boolean): void {
  const lw = w / PX;
  const top = boss ? 0x6b3a2a : 0x8a6a4a;
  const hi = boss ? 0x7e4836 : 0xa07c58;
  const edge = boss ? 0x4a261b : 0x5e4630;
  bake(scene, deskKey(w, boss), lw, 22, (p) => {
    p(0, 0, lw, 10, top);
    p(0, 0, lw, 1, hi);
    p(0, 10, lw, 2, edge);
    // side panels and knee space
    p(0, 12, 3, 10, shade(edge, -0.1));
    p(lw - 3, 12, 3, 10, shade(edge, -0.1));
    p(3, 12, lw - 6, 10, 0x0b0a14, 0.62);
    p(3, 12, lw - 6, 2, 0x0b0a14, 0.35);
    // keyboard + mouse
    const kx = Math.floor(lw / 2) - 6;
    p(kx, 6, 10, 3, 0x2b2d3a);
    p(kx + 1, 7, 8, 1, 0x4a4f75);
    p(kx + 12, 7, 2, 2, 0xcfcfcf);
    // papers / post-its
    p(2, 2, 5, 4, 0xe8e4d8);
    p(3, 3, 3, 1, 0x9aa0b8);
    if (boss) {
      p(lw - 8, 2, 4, 4, 0xf4efe1); // mug
      p(lw - 7, 3, 2, 1, 0x3a2418);
      p(lw - 14, 3, 4, 3, 0xd4af37); // trophy: "Beste final 2019"
    } else {
      p(lw - 5, 2, 3, 3, 0xffc857); // post-it
    }
  });
}

export function ensureFurniture(scene: Phaser.Scene): void {
  // Monitor frame (14 x 12) and screens (11 x 7).
  bake(scene, 'of-monitor', 14, 12, (p) => {
    p(0, 0, 14, 9, 0x22232e);
    p(0, 0, 14, 1, 0x3a3c4c);
    p(1, 1, 12, 7, 0x0d1420);
    p(6, 9, 2, 2, 0x3a3a46);
    p(4, 11, 6, 1, 0x3a3a46);
  });
  const codeColors = [COLORS.keyword, COLORS.string, COLORS.code, COLORS.comment, COLORS.accent];
  for (let s = 0; s < 3; s++) {
    bake(scene, `of-screen-${s}`, 12, 7, (p) => {
      p(0, 0, 12, 7, 0x0f1a2a);
      for (let row = 0; row < 3; row++) {
        let x = 1 + ((row + s) % 3 === 0 ? 0 : 1);
        while (x < 11) {
          const len = 1 + ((x * 7 + row * 3 + s * 5) % 4);
          const c = codeColors[(x + row * 2 + s) % codeColors.length];
          p(x, 1 + row * 2, Math.min(len, 11 - x), 1, c);
          x += len + 1;
        }
      }
    });
  }
  bake(scene, 'of-chair', 12, 12, (p) => {
    p(2, 0, 8, 4, 0x3a3d52);
    p(2, 0, 8, 1, 0x4a4f6a);
    p(1, 4, 10, 6, 0x2b2d3a);
    p(2, 5, 8, 4, 0x33364a);
    p(5, 10, 2, 1, 0x1a1b24);
    p(2, 11, 2, 1, 0x1a1b24);
    p(8, 11, 2, 1, 0x1a1b24);
  });
  bake(scene, 'of-plant', 12, 20, (p) => {
    p(3, 19, 6, 1, 0x000000, 0.3);
    p(3, 13, 6, 6, 0xa0522d);
    p(2, 12, 8, 2, 0xb8653a);
    p(4, 15, 4, 1, 0x8a4524);
    const dark = 0x2f7a3e;
    const light = 0x5fb35f;
    p(5, 1, 2, 11, dark);
    p(2, 3, 3, 3, light);
    p(7, 2, 3, 3, light);
    p(1, 7, 4, 3, dark);
    p(7, 6, 4, 3, dark);
    p(3, 9, 3, 3, light);
    p(6, 9, 3, 3, light);
    p(4, 5, 4, 3, 0x4c9a50);
  });
  bake(scene, 'of-sofa', 48, 16, (p) => {
    const c = 0x5e5aa8;
    p(0, 0, 48, 6, shade(c, -0.15));
    p(0, 6, 48, 8, c);
    p(0, 3, 4, 13, shade(c, -0.25));
    p(44, 3, 4, 13, shade(c, -0.25));
    p(4, 7, 19, 6, shade(c, 0.12));
    p(25, 7, 19, 6, shade(c, 0.12));
    p(0, 14, 48, 2, shade(c, -0.4));
    p(8, 8, 6, 3, 0xffc857); // cushion: "final"
  });
  bake(scene, 'of-meeting-table', 70, 24, (p) => {
    p(0, 0, 70, 18, 0x9a7b5c);
    p(0, 0, 70, 1, 0xb08e6c);
    p(0, 18, 70, 3, 0x6e5440);
    p(2, 21, 3, 3, 0x4e3a2c);
    p(65, 21, 3, 3, 0x4e3a2c);
    // laptop + coffee cups + papers
    p(30, 4, 10, 7, 0x2b2d3a);
    p(31, 5, 8, 5, 0x5ad1ff);
    p(30, 11, 10, 2, 0x4a4f75);
    p(12, 6, 3, 3, 0xf4efe1);
    p(13, 7, 1, 1, 0x3a2418);
    p(54, 9, 3, 3, 0xf4efe1);
    p(55, 10, 1, 1, 0x3a2418);
    p(46, 3, 6, 4, 0xe8e4d8);
    p(20, 11, 6, 4, 0xe8e4d8);
  });
  bake(scene, 'of-kitchen-table', 20, 15, (p) => {
    p(2, 0, 16, 10, 0xd8d2c4);
    p(0, 2, 20, 6, 0xd8d2c4);
    p(2, 0, 16, 1, 0xece6d8);
    p(2, 10, 16, 2, 0xa8a294);
    p(9, 12, 2, 3, 0x6a6a76);
    p(5, 3, 3, 3, 0xf4efe1); // mug
    p(12, 4, 4, 2, 0xe4572e); // leftover pizza box
  });
  bake(scene, 'of-fridge', 17, 24, (p) => {
    p(0, 0, 17, 24, 0xd8dde6);
    p(0, 0, 17, 1, 0xeef1f6);
    p(0, 9, 17, 1, 0xa9b0bc);
    p(14, 3, 1, 4, 0x8a909c);
    p(14, 12, 1, 6, 0x8a909c);
    p(3, 12, 4, 4, 0xffc857); // post-it: "IKKE RØR KAKA"
    p(8, 14, 3, 3, 0x6ee07a);
    p(4, 3, 2, 2, 0xff5a5f);
    p(0, 22, 17, 2, 0x9aa0b8);
  });
  bake(scene, 'of-coffee-machine', 14, 16, (p) => {
    p(0, 15, 14, 1, 0x000000, 0.3);
    p(1, 0, 12, 15, 0x2b2b30);
    p(1, 0, 12, 2, 0x45454e);
    p(3, 3, 8, 3, 0x111116);
    p(4, 4, 3, 1, 0x6ee07a); // display
    p(4, 7, 6, 1, 0x55555e);
    p(6, 8, 2, 2, 0x1a1a1f);
    p(5, 11, 4, 3, 0xf4efe1); // cup
    p(6, 11, 2, 1, 0x6b3f22);
    p(10, 4, 1, 1, 0xff5a5f);
  });
  bake(scene, 'of-sink', 14, 12, (p) => {
    p(0, 0, 14, 12, 0xb8bcc8);
    p(2, 2, 10, 8, 0x7a7f8c);
    p(3, 3, 8, 6, 0x5f6470);
    p(6, 0, 2, 3, 0xd8dde6);
    p(4, 5, 3, 2, 0xf4efe1); // dirty mug
  });
  bake(scene, 'of-water-cooler', 10, 20, (p) => {
    p(1, 19, 8, 1, 0x000000, 0.3);
    p(2, 0, 6, 7, 0x7fc6ff, 0.85);
    p(3, 1, 2, 5, 0xc7e8ff);
    p(1, 7, 8, 12, 0xe8ecf2);
    p(1, 7, 8, 1, 0xffffff);
    p(3, 10, 1, 1, 0x3a7bd5);
    p(6, 10, 1, 1, 0xff5a5f);
    p(1, 17, 8, 2, 0xa9b0bc);
  });
  bake(scene, 'of-rack', 20, 36, (p) => {
    p(0, 34, 20, 2, 0x000000, 0.35);
    p(0, 0, 20, 34, 0x15161e);
    p(0, 0, 20, 1, 0x2e3040);
    p(1, 1, 18, 32, 0x1d1f2a);
    for (let y = 2; y < 32; y += 4) {
      p(2, y, 16, 3, 0x2a2c3a);
      p(3, y + 1, 6, 1, 0x3a3d50);
    }
    p(0, 33, 20, 1, 0x0c0d12);
  });
}

// ------------------------------------------------------------------ boosters

const MINI: Record<string, string[]> = {
  C: ['111', '100', '100', '100', '111'],
  T: ['111', '010', '010', '010', '010'],
  R: ['110', '101', '110', '101', '101'],
  L: ['100', '100', '100', '100', '111'],
  Z: ['111', '001', '010', '100', '111'],
};

function miniText(p: Paint, text: string, x: number, y: number, size: number, color: number): void {
  let cx = x;
  for (const ch of text) {
    const glyph = MINI[ch];
    if (glyph) {
      glyph.forEach((row, r) => {
        for (let c = 0; c < 3; c++) if (row[c] === '1') p(cx + c * size, y + r * size, size, size, color);
      });
    }
    cx += 4 * size;
  }
}

export function boosterKey(id: BoosterId): string {
  return `of-bst-${id}`;
}

export function ensureBoosters(scene: Phaser.Scene): void {
  for (const id of BOOSTER_IDS) {
    bake(scene, boosterKey(id), 14, 14, (p) => {
      const c = BOOSTERS[id].color;
      switch (id) {
        case 'coffee':
          p(5, 0, 1, 2, 0xffffff, 0.55);
          p(7, 1, 1, 2, 0xffffff, 0.55);
          p(3, 4, 8, 1, 0xd8d2c4);
          p(3, 5, 8, 8, 0xf4efe1);
          p(4, 4, 6, 1, 0x3a2418);
          p(3, 8, 8, 3, c);
          p(5, 9, 4, 1, 0xf4efe1);
          p(11, 6, 2, 1, 0xf4efe1);
          p(12, 7, 1, 3, 0xf4efe1);
          p(11, 10, 2, 1, 0xf4efe1);
          p(4, 13, 6, 1, 0xb8b2a4);
          break;
        case 'headphones':
          p(3, 1, 8, 1, c);
          p(2, 2, 1, 1, c);
          p(11, 2, 1, 1, c);
          p(1, 3, 1, 5, c);
          p(12, 3, 1, 5, c);
          p(4, 2, 6, 1, shade(c, 0.4));
          p(0, 7, 4, 6, shade(c, -0.35));
          p(10, 7, 4, 6, shade(c, -0.35));
          p(1, 8, 2, 4, 0x1b1d2e);
          p(11, 8, 2, 4, 0x1b1d2e);
          break;
        case 'rubberduck':
          p(1, 7, 11, 5, c);
          p(2, 6, 8, 1, c);
          p(2, 12, 9, 1, shade(c, -0.25));
          p(6, 1, 6, 6, c);
          p(7, 1, 4, 1, shade(c, 0.4));
          p(10, 3, 1, 1, 0x111111);
          p(12, 4, 2, 2, 0xff8c1a);
          p(3, 8, 5, 2, shade(c, -0.15));
          p(0, 8, 1, 2, c);
          break;
        case 'ctrlz':
          p(1, 12, 12, 2, 0x000000, 0.3);
          p(0, 1, 14, 11, shade(c, -0.35));
          p(1, 1, 12, 9, shade(c, 0.25));
          p(1, 1, 12, 1, shade(c, 0.5));
          miniText(p, 'CTRL', 3, 2, 0.5, 0x2a1838);
          miniText(p, 'Z', 5.5, 5, 1, 0x2a1838);
          break;
        case 'pizza':
          p(1, 1, 12, 2, 0xc68642);
          p(1, 1, 12, 1, 0xdaa060);
          for (let i = 0; i < 10; i++) p(1 + i * 0.5, 3 + i, 12 - i, 1, i % 4 === 3 ? 0xf0b838 : 0xf5c542);
          p(4, 4, 2, 2, 0xc0392b);
          p(8, 5, 2, 2, 0xc0392b);
          p(6, 8, 2, 2, 0xc0392b);
          p(9, 4, 1, 1, 0x6e9a3a);
          break;
      }
    });
  }
}

/** Generate every texture the office needs for this run. */
export function ensureOfficeTextures(scene: Phaser.Scene, people: PersonId[]): void {
  ensureFloors(scene);
  ensureFurniture(scene);
  ensureDesk(scene, 56, false);
  ensureDesk(scene, 80, true);
  ensureBoosters(scene);
  // All three consultants: the one you play, and the two who are colleagues today.
  for (const id of CHARACTER_ORDER) ensureCharacter(scene, playerSkin(id), playerLook(id));
  for (const id of people) ensureCharacter(scene, `np-${id}`, personLook(id));
}
