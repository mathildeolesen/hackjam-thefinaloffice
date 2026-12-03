import type { BoosterId } from '../core/types';

export interface BoosterDef {
  id: BoosterId;
  name: string;
  effect: string;
  /** Colour used for the generated floor icon and HUD chip. */
  color: number;
}

export const BOOSTERS: Record<BoosterId, BoosterDef> = {
  coffee: { id: 'coffee', name: 'Kaffe', effect: 'Du går fortere en kort stund.', color: 0x8b5a2b },
  headphones: { id: 'headphones', name: 'Hodetelefoner', effect: 'Ingen snakker til deg en kort stund.', color: 0x3a7bd5 },
  rubberduck: { id: 'rubberduck', name: 'Gummiand', effect: 'Hint i neste minispill, uansett IQ.', color: 0xf5d142 },
  ctrlz: { id: 'ctrlz', name: 'Ctrl+Z', effect: 'Neste mislykkede minispill kan prøves igjen uten cooldown.', color: 0x9b59b6 },
  pizza: { id: 'pizza', name: 'Overtidspizza', effect: 'Dagen varer én time lenger.', color: 0xe4572e },
};

export const BOOSTER_IDS: BoosterId[] = ['coffee', 'headphones', 'rubberduck', 'ctrlz', 'pizza'];
