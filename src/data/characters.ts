import type { CharacterId, HintLevel, Tier } from '../core/types';

export interface CharacterDef {
  id: CharacterId;
  name: string;
  /** Short profile, e.g. "Den raske". */
  profile: string;
  /** Texture key of the portrait loaded in BootScene. */
  portraitKey: string;
  speed: Tier;
  iq: Tier;
  boldness: Tier;
  /** Colours for the small top-down office sprite, taken from the portraits. */
  colors: { hair: number; skin: number; suit: number; shirt: number; glasses: number | null };
  /** True for long hair (drawn longer on the office sprite). */
  longHair: boolean;
}

export const CHARACTERS: Record<CharacterId, CharacterDef> = {
  blazej: {
    id: 'blazej',
    name: 'Blazej',
    profile: 'Den raske',
    portraitKey: 'portrait-blazej',
    speed: 'high',
    iq: 'low',
    boldness: 'mid',
    colors: { hair: 0x6b3f22, skin: 0xf0b58f, suit: 0x2a2440, shirt: 0xf3e6dc, glasses: 0x3a2a2a },
    longHair: false,
  },
  mathilde: {
    id: 'mathilde',
    name: 'Mathilde',
    profile: 'Den smarte',
    portraitKey: 'portrait-mathilde',
    speed: 'mid',
    iq: 'high',
    boldness: 'low',
    colors: { hair: 0xe8b75a, skin: 0xf2b98f, suit: 0x3a2a38, shirt: 0xf6ece4, glasses: null },
    longHair: true,
  },
  torstein: {
    id: 'torstein',
    name: 'Torstein',
    profile: 'Den frekke',
    portraitKey: 'portrait-torstein',
    speed: 'low',
    iq: 'mid',
    boldness: 'high',
    colors: { hair: 0xe0a85a, skin: 0xf0b48c, suit: 0x23213f, shirt: 0xf4ece6, glasses: 0x1f2340 },
    longHair: false,
  },
};

export const CHARACTER_ORDER: CharacterId[] = ['blazej', 'mathilde', 'torstein'];

export const TIER_LABEL: Record<Tier, string> = { low: 'Lav', mid: 'Middels', high: 'Høy' };

/** What each attribute tier means in numbers. */
export const TIER_STATS = {
  /** Walking speed in px per second. */
  walkSpeed: { low: 115, mid: 145, high: 185 } as Record<Tier, number>,
  hint: { low: 'none', mid: 'one', high: 'all' } as Record<Tier, HintLevel>,
  /** How long a conversation holds the player, by the player's boldness. */
  conversationSeconds: { low: 6, mid: 4, high: 2 } as Record<Tier, number>,
  /** Field of view other people have, by the player's boldness. Low boldness: bigger. */
  fovRadius: { low: 170, mid: 130, high: 95 } as Record<Tier, number>,
  fovAngleDeg: { low: 80, mid: 64, high: 50 } as Record<Tier, number>,
  /** Chance that a "no" is respected. */
  sayNoChance: { low: 0.25, mid: 0.5, high: 0.8 } as Record<Tier, number>,
  /** Seconds it takes to crawl under the desk. You can be seen meanwhile. */
  hideEnterSeconds: { low: 0.8, mid: 0.5, high: 0.25 } as Record<Tier, number>,
} as const;
