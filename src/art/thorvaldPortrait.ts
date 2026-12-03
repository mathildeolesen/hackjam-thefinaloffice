import Phaser from 'phaser';

/** Texture key of Thorvald's generated pixel portrait (square). */
export const THORVALD_PORTRAIT_KEY = 'portrait-thorvald';

const GRID = 64;
const SCALE = 4;
const EMPTY = -1;

// Palette. Middle-aged boss: grey comb-over, red stressed face, dark suit, red tie.
const OUTLINE = 0x140f18;
const SKIN = 0xe39a74;
const SKIN_L = 0xf2b48e;
const SKIN_D = 0xc47a58;
const SKIN_DD = 0x9e5a40;
const FLUSH = 0xd8645a;
const NOSE = 0xd9705e;
const HAIR = 0x9a9aa6;
const HAIR_L = 0xc4c4cc;
const HAIR_D = 0x6a6a76;
const BROW = 0x3b3238;
const EYE_W = 0xf4efe6;
const IRIS = 0x3a5878;
const PUPIL = 0x0b0d14;
const LIP = 0x8a3434;
const SUIT = 0x22243a;
const SUIT_L = 0x34385a;
const SUIT_D = 0x16172a;
const SHIRT = 0xf1ece2;
const SHIRT_D = 0xc9c1b2;
const TIE = 0xb02a2a;
const TIE_L = 0xd04848;
const TIE_D = 0x761c1c;
const COFFEE = 0x7a4a2a;
const COFFEE_L = 0x9a6a3e;
const SWEAT = 0x9fd8ff;
const PEN = 0xffc857;

/**
 * Generates Thorvald's portrait: a 64x64 pixel grid (transparent background,
 * dark outline like the player portraits) rendered at 4x (256x256) with
 * fillRect, so it stays crisp when scaled with nearest filtering.
 */
export function createThorvaldPortrait(scene: Phaser.Scene): void {
  if (scene.textures.exists(THORVALD_PORTRAIT_KEY)) return;

  const buf: number[] = new Array<number>(GRID * GRID).fill(EMPTY);
  const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < GRID && y < GRID;
  const set = (x: number, y: number, c: number): void => {
    if (inside(x, y)) buf[y * GRID + x] = c;
  };
  const get = (x: number, y: number): number => (inside(x, y) ? buf[y * GRID + x] : EMPTY);
  const rect = (x: number, y: number, w: number, h: number, c: number): void => {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) set(xx, yy, c);
  };
  const ellipse = (cx: number, cy: number, rx: number, ry: number, c: number, pred?: (x: number, y: number) => boolean): void => {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1 && (!pred || pred(x, y))) set(x, y, c);
      }
    }
  };
  /** Mirror around the face centre (x + mirror = 63). */
  const both = (x: number, y: number, w: number, h: number, c: number): void => {
    rect(x, y, w, h, c);
    rect(GRID - x - w, y, w, h, c);
  };
  /** Replace only pixels that already hold a given colour (for shading). */
  const recolor = (x: number, y: number, w: number, h: number, from: number, to: number): void => {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) if (get(xx, yy) === from) set(xx, yy, to);
  };

  // ------------------------------------------------------------ body
  // Suit jacket: rounded shoulders widening towards the bottom edge.
  for (let y = 45; y < GRID; y++) {
    const half = y === 45 ? 13 : y === 46 ? 17 : Math.min(30, 19 + (y - 47) * 1.4);
    rect(Math.round(31.5 - half), y, Math.round(half * 2), 1, SUIT);
  }
  // Shoulder highlight (light from the left) and shadow on the right.
  for (let y = 47; y < GRID; y++) {
    const half = Math.min(30, 19 + (y - 47) * 1.4);
    const left = Math.round(31.5 - half);
    const right = Math.round(31.5 + half) - 1;
    rect(left + 1, y, 3, 1, SUIT_L);
    rect(right - 3, y, 3, 1, SUIT_D);
  }
  rect(18, 46, 8, 1, SUIT_L);

  // Neck with shadow under the jaw.
  rect(25, 38, 14, 10, SKIN_D);
  rect(25, 42, 14, 2, SKIN_DD);

  // Shirt V between the lapels.
  for (let y = 44; y < GRID; y++) {
    const half = Math.max(1, 8 - (y - 44) * 0.42);
    rect(Math.round(31.5 - half), y, Math.round(half * 2), 1, SHIRT);
  }
  // Lapels: lighter suit cloth along the V, with a notch.
  for (let y = 46; y < GRID; y++) {
    const half = Math.max(1, 8 - (y - 44) * 0.42);
    const l = Math.round(31.5 - half);
    const r = Math.round(31.5 + half);
    rect(l - 4, y, 4, 1, SUIT_L);
    rect(r, y, 4, 1, SUIT_L);
    set(l - 5, y, SUIT_D);
    set(r + 4, y, SUIT_D);
  }
  both(18, 50, 2, 1, SUIT_D); // lapel notches
  both(19, 51, 1, 1, SUIT_D);

  // Collar points.
  for (let i = 0; i < 5; i++) {
    both(23 + i, 44 + i, 3, 1, SHIRT);
  }
  both(23, 44, 1, 1, SHIRT_D);
  both(25, 48, 3, 1, SHIRT_D);

  // Tie: knot, then a widening blade with diagonal stripes.
  rect(30, 45, 4, 3, TIE);
  rect(30, 45, 4, 1, TIE_D);
  rect(31, 46, 1, 1, TIE_L);
  for (let y = 48; y < GRID; y++) {
    const w = y < 51 ? 4 : 6;
    rect(y < 51 ? 30 : 29, y, w, 1, TIE);
    set(y < 51 ? 30 : 29, y, TIE_L);
    set(y < 51 ? 33 : 34, y, TIE_D);
  }
  for (let y = 50; y < GRID; y += 4) {
    for (let i = 0; i < 3; i++) if (get(30 + i, y + i) === TIE) set(30 + i, y + i, TIE_D);
  }

  // Coffee stain on the shirt (and a splash on the tie).
  rect(26, 50, 2, 3, COFFEE);
  rect(27, 53, 1, 1, COFFEE);
  set(25, 51, COFFEE_L);
  set(28, 49, COFFEE_L);
  set(31, 55, COFFEE);
  set(32, 56, COFFEE);

  // Breast pocket with a yellow pen (viewer's right).
  rect(42, 55, 8, 1, SUIT_D);
  rect(44, 52, 1, 3, PEN);
  rect(46, 53, 1, 2, 0x5ad1ff);

  // ------------------------------------------------------------ head
  // Ears.
  ellipse(16.5, 26.5, 3, 5, SKIN);
  ellipse(47.5, 26.5, 3, 5, SKIN);
  rect(15, 24, 2, 5, SKIN_D);
  rect(48, 24, 1, 5, SKIN_DD);
  set(16, 26, FLUSH);
  set(47, 26, FLUSH);

  // Head: broad, square-ish jaw, slightly heavy jowls.
  ellipse(31.5, 24, 13.5, 16, SKIN);
  rect(19, 24, 26, 14, SKIN);
  ellipse(31.5, 37, 11.5, 5.5, SKIN);
  // Shade the right side of the face, highlight the forehead.
  for (let y = 12; y < 42; y++) {
    for (let x = 40; x < 46; x++) if (get(x, y) === SKIN && get(x + 1, y) !== SKIN) set(x, y, SKIN_D);
  }
  rect(24, 12, 12, 2, SKIN_L);
  rect(26, 11, 8, 1, SKIN_L);
  // Jaw and chin.
  recolor(22, 41, 20, 2, SKIN, SKIN_D);
  rect(31, 40, 2, 1, SKIN_D); // chin dimple

  // Hair: grey, receding, a brave comb-over across a shiny scalp.
  ellipse(31.5, 22, 14.5, 15, HAIR, (x, y) => y <= 11 && !(y >= 9 && x >= 23 && x <= 40));
  ellipse(31.5, 24, 14.5, 16, HAIR, (x, y) => y >= 10 && y <= 25 && (x <= 19 || x >= 44));
  // Comb-over strands with skin showing between them.
  for (let x = 22; x <= 41; x++) {
    if (x % 3 !== 0) set(x, 9, HAIR);
    if (x % 4 !== 1 && x < 38) set(x, 10, HAIR_D);
  }
  rect(20, 7, 8, 1, HAIR_L);
  rect(36, 7, 4, 1, HAIR_L);
  recolor(16, 18, 4, 8, HAIR, HAIR_D);
  recolor(44, 18, 4, 8, HAIR, HAIR_D);
  rect(18, 12, 1, 4, HAIR_L);
  // Shine on the bald spot.
  rect(29, 6, 3, 1, SKIN_L);

  // Stress vein on the temple and a drop of sweat.
  set(39, 13, FLUSH);
  set(40, 14, FLUSH);
  set(39, 15, FLUSH);
  set(40, 16, FLUSH);
  set(23, 13, SWEAT);
  rect(23, 14, 1, 2, SWEAT);
  rect(22, 14, 1, 1, 0xffffff);

  // Fierce eyebrows, thick and slanting down towards the nose.
  for (let x = 21; x <= 30; x++) {
    const y = 18 + Math.floor(((x - 21) * 4) / 10);
    const h = x >= 27 ? 3 : 2;
    rect(x, y, 1, h, BROW);
    rect(GRID - 1 - x, y, 1, h, BROW);
  }
  // Frown lines between the brows.
  rect(31, 19, 1, 3, SKIN_DD);
  rect(32, 20, 1, 2, SKIN_D);

  // Eyes: narrowed, glaring at you.
  both(23, 24, 7, 2, EYE_W);
  both(26, 24, 3, 2, IRIS);
  both(27, 24, 2, 2, PUPIL);
  set(27, 24, 0xffffff);
  set(35, 24, 0xffffff);
  both(23, 23, 7, 1, SKIN_DD); // heavy upper lids
  both(22, 24, 1, 1, SKIN_DD);
  // Tired bags under the eyes.
  both(23, 26, 7, 1, SKIN_D);
  both(24, 27, 5, 1, SKIN_D);

  // Red, flushed cheeks (dithered).
  for (let y = 28; y < 34; y++) {
    for (let x = 19; x < 26; x++) {
      if ((x + y) % 2 === 0) {
        if (get(x, y) === SKIN) set(x, y, FLUSH);
        if (get(GRID - 1 - x, y) === SKIN || get(GRID - 1 - x, y) === SKIN_D) set(GRID - 1 - x, y, FLUSH);
      }
    }
  }

  // Nose: big, red-tipped.
  rect(30, 24, 4, 6, SKIN);
  rect(30, 25, 1, 5, SKIN_L);
  rect(33, 25, 1, 5, SKIN_D);
  ellipse(32, 31.5, 3.5, 2.5, NOSE);
  rect(30, 30, 2, 1, 0xec9a84);
  set(30, 33, SKIN_DD);
  set(33, 33, SKIN_DD);
  both(27, 31, 1, 2, SKIN_D);

  // Moustache: thick grey walrus.
  rect(25, 34, 14, 2, HAIR);
  both(23, 35, 3, 3, HAIR);
  rect(27, 36, 10, 1, HAIR_D);
  rect(28, 34, 3, 1, HAIR_L);
  both(23, 37, 2, 1, HAIR_D);

  // Mouth: a deep frown with corners pulled down.
  rect(28, 38, 8, 1, LIP);
  both(26, 39, 2, 1, LIP);
  rect(29, 39, 6, 1, SKIN_D);
  // Nose-to-mouth lines.
  both(24, 32, 1, 3, SKIN_D);

  // ------------------------------------------------------------ outline
  const out = buf.slice();
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      if (get(x, y) !== EMPTY) continue;
      if (get(x - 1, y) !== EMPTY || get(x + 1, y) !== EMPTY || get(x, y - 1) !== EMPTY || get(x, y + 1) !== EMPTY) {
        out[y * GRID + x] = OUTLINE;
      }
    }
  }

  // ------------------------------------------------------------ render runs
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  for (let y = 0; y < GRID; y++) {
    let x = 0;
    while (x < GRID) {
      const c = out[y * GRID + x];
      let end = x + 1;
      while (end < GRID && out[y * GRID + end] === c) end++;
      if (c !== EMPTY) g.fillStyle(c, 1).fillRect(x * SCALE, y * SCALE, (end - x) * SCALE, SCALE);
      x = end;
    }
  }

  g.generateTexture(THORVALD_PORTRAIT_KEY, GRID * SCALE, GRID * SCALE);
  g.destroy();
  scene.textures.get(THORVALD_PORTRAIT_KEY).setFilter(Phaser.Textures.FilterMode.NEAREST);
}
