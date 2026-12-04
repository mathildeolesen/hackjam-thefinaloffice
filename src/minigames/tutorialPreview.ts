import type Phaser from 'phaser';
import type { MinigameKey } from '../core/types';
import { COLORS, CSS, termText } from '../ui/theme';
import { createSpaceShooterTextures } from './spaceShooterSprites';

export const TUTORIAL_PREVIEW_WIDTH = 392;

function createPreview(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  x: number,
  y: number,
) {
  const graphics = scene.add.graphics().setPosition(x, y);
  container.add(graphics);

  return {
    box(left: number, top: number, w: number, h: number, fill: number, edge?: number) {
      graphics.fillStyle(fill, 1).fillRect(left, top, w, h);
      if (edge !== undefined) graphics.lineStyle(1, edge).strokeRect(left + 0.5, top + 0.5, w - 1, h - 1);
    },
    label(left: number, top: number, text: string, color: string = CSS.code, size = 20, align = 0) {
      const label = termText(scene, x + left, y + top, text, size, color).setOrigin(align, 0);
      container.add(label);
      return label;
    },
    sprite(key: string, left: number, top: number, scale = 1) {
      container.add(scene.add.image(x + left, y + top, key).setScale(scale));
    },
  };
}

type Preview = ReturnType<typeof createPreview>;

const SELECTED = 0x24364a;
const GREEN = 0x173a24;
const RED = 0x4a1c20;
const GOLD = 0x3d3025;

function windowFrame(preview: Preview, title: string): void {
  const { box, label } = preview;
  box(0, 0, TUTORIAL_PREVIEW_WIDTH, 172, COLORS.bg, COLORS.border);
  box(1, 1, TUTORIAL_PREVIEW_WIDTH - 2, 26, COLORS.panelLight);
  label(12, 3, title, CSS.ink);
  label(380, 4, 'EKSEMPEL', CSS.muted, 18, 1);
}

const examples: Record<MinigameKey, { title: string; draw: (preview: Preview) => void }> = {
  'which-final': {
    title: 'Leveranse / FINAL',
    draw({ box, label }) {
      label(30, 34, 'Navn', CSS.keyword);
      label(182, 34, 'Endret', CSS.accent);
      [
        ['final.docx', '01.12.2026 09:12'],
        ['final_v2.docx', '03.12.2026 14:07'],
        ['final_FINAL.docx', '02.12.2026 15:52'],
      ].forEach(([file, time], index) => {
        const y = 58 + index * 25;
        const selected = index === 1;
        if (selected) box(10, y, 372, 24, SELECTED, COLORS.accent);
        box(17, y + 6, 8, 11, COLORS.keyword);
        label(30, y + 2, file, CSS.string, 18);
        label(182, y + 2, time, selected ? CSS.good : CSS.code, 18);
        if (selected) label(368, y + 2, 'Nyest', CSS.good, 18, 1);
      });
      label(16, 143, 'Enter eller klikk på final_v2.docx', CSS.accent, 18);
    },
  },
  'name-version': {
    title: 'Lagre som ...',
    draw({ box, label }) {
      label(16, 44, 'Filnavn:', CSS.keyword);
      box(14, 68, 364, 52, COLORS.panel, COLORS.accent);
      box(174, 77, 23, 34, SELECTED);
      [...'final_v3'].forEach((char, index) => {
        label(42 + index * 24, 78, char, index < 6 ? CSS.good : CSS.muted, 40, 0.5);
      });
      label(228, 85, '.zip', CSS.string, 28);
      label(16, 137, 'Neste tast: v', CSS.accent);
    },
  },
  rollback: {
    title: '$ git log --oneline',
    draw({ box, label }) {
      box(20, 52, 2, 67, COLORS.border);
      [
        { hash: '4c2a1e', name: 'final_v4', status: 'rød', color: CSS.bad },
        { hash: 'e817b9', name: 'final_v3', status: 'grønn', color: CSS.good },
        { hash: 'c602fb', name: 'final_v2', status: '?', color: CSS.muted },
      ].forEach(({ hash, name, status, color }, index) => {
        const y = 40 + index * 30;
        if (index === 1) box(10, y, 372, 28, SELECTED, COLORS.accent);
        box(17, y + 11, 8, 8, COLORS.warn);
        label(32, y + 4, hash, CSS.warn);
        label(134, y + 4, name, CSS.code);
        label(368, y + 4, status, color, 20, 1);
      });
      label(16, 143, '[ Space ] Kjør bygg', CSS.muted, 18);
      label(376, 143, '[ Enter ] Rull tilbake', CSS.accent, 18, 1);
    },
  },
  'find-bug': {
    title: 'release.ts',
    draw({ box, label }) {
      box(10, 37, 29, 92, COLORS.panel);
      box(10, 60, 218, 23, SELECTED, COLORS.accent);
      label(24, 40, '1', CSS.muted, 18, 0.5);
      label(24, 62, '2', CSS.accent, 18, 0.5);
      label(24, 84, '3', CSS.muted, 18, 0.5);
      label(24, 106, '4', CSS.muted, 18, 0.5);
      label(47, 40, 'let i = 0;', CSS.code, 18);
      const before = label(47, 62, 'for (; i ', CSS.code, 18);
      const match = label(47 + before.width, 62, '<=', CSS.warn, 18);
      label(47 + before.width + match.width, 62, ' n; i++) {', CSS.code, 18);
      label(47, 84, '  sjekk(i);', CSS.code, 18);
      label(47, 106, '}', CSS.code, 18);
      box(236, 37, 144, 92, COLORS.panel, COLORS.border);
      label(246, 44, 'BUG-RAPPORT', CSS.warn, 18);
      label(246, 71, '[ ] Finn <=', CSS.ink, 18);
      label(16, 140, 'Linja med <= er den du skal velge.', CSS.accent, 18);
    },
  },
  'fix-tests': {
    title: '$ npm test',
    draw({ box, label }) {
      ['login', 'checkout', 'export'].forEach((test, index) => {
        const x = 12 + index * 124;
        const failed = index === 1;
        box(x, 52, 118, 70, failed ? RED : GREEN, failed ? COLORS.bad : COLORS.good);
        label(x + 9, 59, String(index + 1), CSS.keyword, 18);
        label(x + 28, 59, test, failed ? CSS.bad : CSS.code, 18);
        label(x + 9, 83, failed ? 'FAIL' : 'PASS', failed ? CSS.bad : CSS.good, 18);
        if (failed) {
          box(x + 9, 107, 100, 5, COLORS.bg);
          box(x + 9, 107, 37, 5, COLORS.warn);
        }
      });
      label(16, 139, 'Trykk 2 før lunta på test 2 går ut.', CSS.accent, 18);
    },
  },
  'merge-conflict': {
    title: 'Merge-konflikt',
    draw({ box, label }) {
      label(14, 38, '<<<<<<< HEAD', CSS.keyword, 18);
      label(208, 38, '>>>>>>> feature', CSS.string, 18);
      const before = label(14, 59, 'let ', CSS.code, 22);
      const name = label(14 + before.width, 59, 'kaffe', CSS.warn, 22);
      label(14 + before.width + name.width, 59, ' = 0;', CSS.code, 22);
      box(14 + before.width, 81, name.width, 2, COLORS.warn);
      box(12, 97, 176, 32, GREEN, COLORS.good);
      box(204, 97, 176, 32, COLORS.panel, COLORS.border);
      label(22, 101, 'kaffe++;', CSS.good, 22);
      label(214, 101, 'coffee++;', CSS.muted, 22);
      label(16, 142, 'Trykk ← eller A for å velge kaffe++.', CSS.accent, 18);
    },
  },
  'code-review': {
    title: 'PR #24  •  final_v2 → main',
    draw({ box, label }) {
      label(228, 34, 'Merge-strek', CSS.bad, 18, 1);
      for (let x = 12; x < 228; x += 12) box(x, 56, 6, 2, COLORS.bad);
      label(14, 70, '↑', CSS.accent, 26);
      box(35, 69, 193, 33, SELECTED, COLORS.accent);
      box(42, 81, 6, 6, COLORS.bad);
      label(52, 76, '+', CSS.good, 18);
      const log = label(65, 75, 'console.log', CSS.warn, 20);
      label(65 + log.width, 75, "('test');", CSS.code, 20);
      box(236, 36, 144, 80, COLORS.panel, COLORS.border);
      label(246, 41, 'SJEKKLISTE', CSS.warn, 18);
      label(246, 63, 'x console.log', CSS.bad, 18);
      label(246, 86, 'x TODO og FIXME', CSS.code, 16);
      box(12, 123, 177, 33, GREEN, COLORS.good);
      box(201, 123, 179, 33, RED, COLORS.bad);
      label(100, 128, '[ A ] Godkjenn', CSS.good, 20, 0.5);
      label(291, 128, '[ R ] Avvis nå', CSS.bad, 20, 0.5);
    },
  },
  'ship-final': {
    title: '$ ci run --pipeline final_v2',
    draw({ box, label }) {
      ['build', 'login', 'export', 'smoke'].forEach((test, index) => {
        const x = index < 2 ? 12 : 201;
        const y = 37 + (index % 2) * 29;
        box(x, y, 179, 24, COLORS.panel);
        box(x + 8, y + 7, 10, 10, COLORS.good);
        label(x + 24, y + 2, 'PASS', CSS.good, 18);
        label(x + 75, y + 2, test, CSS.code, 18);
      });
      label(196, 96, 'Alle tester er grønne!', CSS.good, 20, 0.5);
      box(48, 121, 296, 36, 0x2a8a3a, COLORS.good);
      label(196, 127, 'LEVER final_v2.zip', CSS.ink, 24, 0.5);
    },
  },
  'space-shooter': {
    title: 'Skyt ned bugene',
    draw({ box, label, sprite }) {
      box(12, 36, 368, 116, 0x11121c, COLORS.border);
      for (const [x, y] of [[20, 72], [50, 49], [153, 47], [278, 55], [358, 80], [305, 115], [60, 108]]) {
        box(x, y, 2, 2, COLORS.border);
      }
      sprite('ss-bug2-n-0', 96, 57, 0.8);
      sprite('ss-bug2-z-0', 200, 56, 0.8);
      sprite('ss-bug2-n-1', 310, 74, 0.8);
      label(311, 88, '↓', CSS.warn, 20, 0.5);
      sprite('ss-bullet', 200, 80);
      sprite('ss-ship', 200, 109);
      label(146, 98, '←', CSS.accent, 24);
      label(242, 98, '→', CSS.accent, 24);
      for (let x = 13; x < 379; x += 10) box(x, 125, 6, 2, COLORS.good);
      label(20, 131, 'PROD', CSS.good, 18);
      label(370, 131, '>> final_v2.zip', CSS.good, 18, 1);
    },
  },
};

export function drawTutorialPreview(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  x: number,
  y: number,
  key: MinigameKey | 'thorvald',
): void {
  const preview = createPreview(scene, container, x, y);
  if (key === 'thorvald') {
    windowFrame(preview, 'ChatGPT / Thorvald');
    drawThorvaldStates(preview, 12, 39, 368);
    preview.box(12, 96, 180, 48, COLORS.panel, COLORS.border);
    preview.label(21, 99, 'ChatGPT', CSS.ink, 18);
    preview.label(21, 119, '> løser konflikten ...', CSS.good, 18);
    preview.box(200, 96, 180, 48, COLORS.panel, COLORS.border);
    preview.label(209, 99, 'ChatGPT', CSS.muted, 18);
    preview.label(209, 119, '> skjult', CSS.muted, 18);
    return;
  }
  if (key === 'space-shooter') createSpaceShooterTextures(scene);
  const example = examples[key];
  windowFrame(preview, example.title);
  example.draw(preview);
}

function drawThorvaldStates({ box, label }: Preview, x: number, y: number, width: number): void {
  const w = Math.floor((width - 8) / 2);
  const right = x + w + 8;
  box(x, y, w, 50, GREEN, COLORS.good);
  label(x + 9, y + 4, 'Thorvald: i Excel', CSS.good, 18);
  label(x + 9, y + 24, 'Hold Space', CSS.ink);
  box(right, y, w, 50, GOLD, COLORS.warn);
  label(right + 9, y + 4, 'Hm?', CSS.warn, 18);
  label(right + 9, y + 24, 'Slipp Space', CSS.ink);
}

export function drawThorvaldPreviewStrip(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  x: number,
  y: number,
  width: number,
): void {
  const preview = createPreview(scene, container, x, y);
  preview.box(0, 0, width, 50, COLORS.bg, COLORS.border);
  preview.label(12, 4, 'THORVALD-VRI', CSS.warn, 18);
  preview.label(12, 24, 'Valgfri ChatGPT-hjelp.', CSS.code, 18);
  drawThorvaldStates(preview, 188, 0, width - 188);
}
