import Phaser from 'phaser';
import { FONT_PIXEL, FONT_TERM } from '../config';

/** Shared palette (numbers for Graphics/Rectangles). */
export const COLORS = {
  bg: 0x0d0e17,
  panel: 0x1b1d2e,
  panelLight: 0x2a2d45,
  border: 0x4a4f75,
  ink: 0xf4efe1,
  muted: 0x9aa0b8,
  accent: 0x5ad1ff,
  good: 0x6ee07a,
  bad: 0xff5a5f,
  warn: 0xffc857,
  code: 0xd4d4d4,
  comment: 0x6a9955,
  keyword: 0x569cd6,
  string: 0xce9178,
  floor: 0x3b3a4f,
  wall: 0x24233a,
} as const;

/** Same palette as CSS strings (for Text objects). */
export const CSS = {
  bg: '#0d0e17',
  panel: '#1b1d2e',
  ink: '#f4efe1',
  muted: '#9aa0b8',
  accent: '#5ad1ff',
  good: '#6ee07a',
  bad: '#ff5a5f',
  warn: '#ffc857',
  code: '#d4d4d4',
  comment: '#6a9955',
  keyword: '#569cd6',
  string: '#ce9178',
} as const;

/** Pixel-font text (Press Start 2P). Use sizes 8, 16, 24 or 32. */
export function pixelText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  size = 16,
  color: string = CSS.ink,
): Phaser.GameObjects.Text {
  return scene.add.text(x, y, text, { fontFamily: FONT_PIXEL, fontSize: `${size}px`, color });
}

/** Terminal-font text (VT323) for dialogue, body text and code. Use sizes 16 to 32. */
export function termText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  size = 24,
  color: string = CSS.ink,
): Phaser.GameObjects.Text {
  return scene.add.text(x, y, text, { fontFamily: FONT_TERM, fontSize: `${size}px`, color });
}

/** A framed pixel panel (filled rectangle with a 2px border). */
export function framedPanel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: number = COLORS.panel,
  border: number = COLORS.border,
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  g.fillStyle(fill, 1).fillRect(x, y, w, h);
  g.lineStyle(2, border, 1).strokeRect(x + 1, y + 1, w - 2, h - 2);
  return g;
}
