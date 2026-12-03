import Phaser from 'phaser';
import { PEOPLE } from '../../data/people';
import type { PersonId } from '../../core/types';
import { COLORS } from '../theme';

/** Size in texels of a generated face (scale it up with nearest filtering). */
export const FACE_SIZE = 16;

/**
 * Returns the texture key of a small generated 16x16 pixel face for an office person,
 * drawn from the PEOPLE colours. Creates the texture the first time.
 */
export function personFaceKey(scene: Phaser.Scene, id: PersonId): string {
  const key = `hud-face-${id}`;
  if (scene.textures.exists(key)) return key;
  const { hair, skin, top } = PEOPLE[id].colors;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const px = (x: number, y: number, w: number, h: number, c: number): void => {
    g.fillStyle(c, 1).fillRect(x, y, w, h);
  };
  const shade = (c: number, f: number): number => {
    const r = Math.round(((c >> 16) & 0xff) * f);
    const gg = Math.round(((c >> 8) & 0xff) * f);
    const b = Math.round((c & 0xff) * f);
    return (Math.min(255, r) << 16) | (Math.min(255, gg) << 8) | Math.min(255, b);
  };
  const dark = 0x1a1a22;

  // Background: office wall.
  px(0, 0, 16, 16, COLORS.panelLight);
  px(0, 12, 16, 4, COLORS.panel);
  // Shoulders / top.
  px(2, 12, 12, 4, top);
  px(1, 14, 14, 2, top);
  px(2, 12, 12, 1, shade(top, 1.25));
  // Neck.
  px(6, 11, 4, 2, shade(skin, 0.85));
  // Head.
  px(4, 3, 8, 8, skin);
  px(5, 10, 6, 1, skin);
  px(11, 4, 1, 6, shade(skin, 0.85));
  // Ears.
  px(3, 6, 1, 2, shade(skin, 0.9));
  px(12, 6, 1, 2, shade(skin, 0.9));
  // Hair.
  px(4, 2, 8, 2, hair);
  px(3, 3, 1, 3, hair);
  px(12, 3, 1, 3, hair);
  px(5, 1, 6, 1, hair);
  // Eyes and mouth.
  px(6, 6, 1, 1, dark);
  px(9, 6, 1, 1, dark);
  px(7, 9, 2, 1, shade(skin, 0.6));

  // A small detail per person.
  switch (id) {
    case 'techlead': // Glasses and a hoodie string.
      px(5, 5, 3, 3, dark);
      px(8, 5, 3, 3, dark);
      px(6, 6, 1, 1, 0xbfe6ff);
      px(9, 6, 1, 1, 0xbfe6ff);
      px(6, 13, 1, 3, COLORS.ink);
      px(9, 13, 1, 3, COLORS.ink);
      break;
    case 'pm': // Headset for back-to-back meetings.
      px(3, 4, 1, 5, dark);
      px(4, 9, 3, 1, dark);
      px(4, 2, 8, 1, dark);
      break;
    case 'customer': // Shirt and tie.
      px(6, 12, 4, 2, COLORS.ink);
      px(7, 12, 2, 4, COLORS.bad);
      break;
    case 'chatty': // Big smile, always talking.
      px(6, 9, 4, 1, shade(skin, 0.5));
      px(7, 10, 2, 1, COLORS.bad);
      break;
    case 'otherproject': // Coffee-stained eyes: tired from their own final version.
      px(6, 7, 1, 1, shade(skin, 0.7));
      px(9, 7, 1, 1, shade(skin, 0.7));
      break;
    case 'hr': // Long hair and a lanyard.
      px(3, 6, 1, 5, hair);
      px(12, 6, 1, 5, hair);
      px(7, 12, 1, 3, COLORS.accent);
      px(7, 15, 2, 1, COLORS.ink);
      break;
    case 'thorvald':
      px(5, 5, 2, 1, dark);
      px(9, 5, 2, 1, dark);
      break;
  }

  g.generateTexture(key, FACE_SIZE, FACE_SIZE);
  g.destroy();
  return key;
}
