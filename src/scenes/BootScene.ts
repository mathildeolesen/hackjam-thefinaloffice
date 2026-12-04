import Phaser from 'phaser';
import torsteinUrl from '../../torstein.png';
import blazejUrl from '../../blazej.png';
import mathildeUrl from '../../mathilde.png';
import thorvaldUrl from '../../thorvald.png';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import { SCENES } from '../core/flow';
import { THORVALD_PORTRAIT_KEY, createThorvaldPortrait } from '../art/thorvaldPortrait';
import { Audio } from '../audio/Audio';
import { CSS, pixelText } from '../ui/theme';

const officeCharacterSprites = import.meta.glob<string>('../art/office/*/of-ch-*.png', {
  eager: true,
  import: 'default',
  query: '?url',
});

/** Loads the artwork and fonts, then opens the menu. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENES.boot);
  }

  preload(): void {
    pixelText(this, GAME_WIDTH / 2, GAME_HEIGHT / 2, 'Laster final.zip ...', 16, CSS.muted).setOrigin(0.5);
    this.load.image('portrait-torstein', torsteinUrl);
    this.load.image('portrait-blazej', blazejUrl);
    this.load.image('portrait-mathilde', mathildeUrl);
    this.load.image(THORVALD_PORTRAIT_KEY, thorvaldUrl);

    // The filenames match the texture keys used by the existing walk cycle.
    for (const [path, url] of Object.entries(officeCharacterSprites)) {
      const key = path.slice(path.lastIndexOf('/') + 1, -4);
      this.load.image(key, url);
    }
  }

  create(): void {
    // The portraits are large; smooth filtering looks better when they are scaled down.
    for (const key of ['portrait-torstein', 'portrait-blazej', 'portrait-mathilde', THORVALD_PORTRAIT_KEY]) {
      if (this.textures.exists(key)) this.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
    // Fallback: draws Thorvald in code only if thorvald.png failed to load.
    createThorvaldPortrait(this);
    Audio.init();

    const fonts = [document.fonts.load('16px "Press Start 2P"'), document.fonts.load('24px "VT323"')];
    Promise.allSettled(fonts).then(() => this.scene.start(SCENES.menu));
  }
}
