import Phaser from 'phaser';
import '@fontsource/press-start-2p';
import '@fontsource/vt323';
import { GAME_HEIGHT, GAME_WIDTH } from './config';
import { registerFlow } from './core/flow';
import { BootScene } from './scenes/BootScene';
import { MenuScene } from './scenes/MenuScene';
import { IntroScene } from './scenes/IntroScene';
import { DayTransitionScene } from './scenes/DayTransitionScene';
import { OfficeScene } from './scenes/OfficeScene';
import { HudScene } from './scenes/HudScene';
import { GameOverScene } from './scenes/GameOverScene';
import { MINIGAME_SCENES } from './minigames';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  backgroundColor: '#0d0e17',
  pixelArt: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  physics: { default: 'arcade', arcade: { debug: false } },
  // Order matters: later scenes render on top (Office < Hud < minigames).
  scene: [BootScene, MenuScene, IntroScene, DayTransitionScene, OfficeScene, HudScene, GameOverScene, ...MINIGAME_SCENES],
});

registerFlow(game);

// Handy in the browser console while testing.
(window as unknown as { game: Phaser.Game }).game = game;
