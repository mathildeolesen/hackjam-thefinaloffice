import type { BoosterId, CharacterId } from '../core/types';

/**
 * The two consultants you did NOT pick still work here. They never interrupt
 * you, and each one helps in the way that fits them: walk up and press E.
 */
export interface TeammateDef {
  id: CharacterId;
  /** The booster effect this teammate gives. */
  gives: BoosterId;
  /** Shown in the prompt: "E: Blazej henter kaffe til deg". */
  offer: string;
}

export const TEAMMATES: Record<CharacterId, TeammateDef> = {
  blazej: { id: 'blazej', gives: 'coffee', offer: 'henter kaffe til deg' },
  mathilde: { id: 'mathilde', gives: 'rubberduck', offer: 'låner deg gummianda si' },
  torstein: { id: 'torstein', gives: 'headphones', offer: 'låner deg hodetelefonene sine' },
};
