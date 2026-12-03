import type Phaser from 'phaser';
import { COLORS } from '../ui/theme';

const PX = 3;

const SHIP_MAP = [
  '.....X.....',
  '....XAX....',
  '....XAX....',
  '...XXXXX...',
  '.X.XXXXX.X.',
  'XXXXXXXXXXX',
  'XXX.XXX.XXX',
  'X...F.F...X',
];

// Top-down beetles (literal software bugs): antennae, head with eyes, a shell
// split down the middle (D) and six legs that alternate between the two frames.
const BUG_MAPS = [
  [
    '.X.......X.',
    '..X.....X..',
    '...XXXXX...',
    'X.XXEXEXX.X',
    '.XXXXXXXXX.',
    'X.XXXDXXX.X',
    '.XXXXDXXXX.',
    'X.XXXDXXX.X',
    '...XXXXX...',
  ],
  [
    '..X.....X..',
    '.X.......X.',
    '...XXXXX...',
    '.XXXEXEXXX.',
    'X.XXXXXXX.X',
    '.XXXXDXXXX.',
    'X.XXXDXXX.X',
    '.XXXXDXXXX.',
    '...XXXXX...',
  ],
];

const BOOM_MAP = [
  'W...Y...W',
  '.W..Y..W.',
  '..WYYYW..',
  '..YYWYY..',
  'YYYWWWYYY',
  '..YYWYY..',
  '..WYYYW..',
  '.W..Y..W.',
  'W...Y...W',
];

const BULLET_MAP = ['X', 'X', 'W', 'W', 'X'];

export function createSpaceShooterTextures(scene: Phaser.Scene): void {
  pixelTexture(scene, 'ss-ship', SHIP_MAP, PX, { X: COLORS.accent, A: COLORS.ink, F: COLORS.warn });
  // Texture keys carry a version suffix so a hot reload never reuses an old sprite.
  pixelTexture(scene, 'ss-bug2-n-0', BUG_MAPS[0], PX, { X: COLORS.bad, E: COLORS.ink, D: 0x7a1f24 });
  pixelTexture(scene, 'ss-bug2-n-1', BUG_MAPS[1], PX, { X: COLORS.bad, E: COLORS.ink, D: 0x7a1f24 });
  pixelTexture(scene, 'ss-bug2-z-0', BUG_MAPS[0], PX, { X: COLORS.warn, E: COLORS.bad, D: 0x8a5a12 });
  pixelTexture(scene, 'ss-bug2-z-1', BUG_MAPS[1], PX, { X: COLORS.warn, E: COLORS.bad, D: 0x8a5a12 });
  pixelTexture(scene, 'ss-bullet', BULLET_MAP, 2, { X: COLORS.good, W: COLORS.ink });
  pixelTexture(scene, 'ss-boom', BOOM_MAP, PX, { Y: COLORS.warn, W: COLORS.ink });
}

function pixelTexture(scene: Phaser.Scene, key: string, map: string[], px: number, palette: Record<string, number>): void {
  if (scene.textures.exists(key)) return;
  const g = scene.add.graphics();
  map.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const col = palette[row[x]];
      if (col === undefined) continue;
      g.fillStyle(col, 1).fillRect(x * px, y * px, px, px);
    }
  });
  g.generateTexture(key, map[0].length * px, map.length * px);
  g.destroy();
}
