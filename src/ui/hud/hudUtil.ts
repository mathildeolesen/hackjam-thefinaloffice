import Phaser from 'phaser';
import { COLORS } from '../theme';

/** Depths inside the HUD scene. */
export const HUD_DEPTH = {
  indicators: 3,
  conversation: 5,
  bars: 10,
  floats: 15,
  pause: 30,
  toasts: 40,
} as const;

/** Linear blend between two 0xRRGGBB colours. */
export function mixColor(a: number, b: number, t: number): number {
  const k = Phaser.Math.Clamp(t, 0, 1);
  const ar = (a >> 16) & 0xff;
  const ag = (a >> 8) & 0xff;
  const ab = a & 0xff;
  const br = (b >> 16) & 0xff;
  const bg = (b >> 8) & 0xff;
  const bb = b & 0xff;
  const r = Math.round(ar + (br - ar) * k);
  const g = Math.round(ag + (bg - ag) * k);
  const bl = Math.round(ab + (bb - ab) * k);
  return (r << 16) | (g << 8) | bl;
}

/** Bar colour for a 0..1 progress value: red, then yellow, then green. */
export function progressColor(p: number): number {
  if (p < 0.5) return mixColor(COLORS.bad, COLORS.warn, p / 0.5);
  return mixColor(COLORS.warn, COLORS.good, (p - 0.5) / 0.5);
}

export function toCss(c: number): string {
  return `#${c.toString(16).padStart(6, '0')}`;
}

/** Draw a pixel progress bar (with 1px notches every `notch` px). */
export function drawPixelBar(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  frac: number,
  color: number,
  back: number = COLORS.bg,
): void {
  g.fillStyle(back, 1).fillRect(x, y, w, h);
  const fw = Math.round(w * Phaser.Math.Clamp(frac, 0, 1));
  if (fw > 0) g.fillStyle(color, 1).fillRect(x, y, fw, h);
}
