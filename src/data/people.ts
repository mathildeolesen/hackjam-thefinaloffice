import type { PersonId } from '../core/types';

export interface PersonDef {
  id: PersonId;
  /** Role shown in the UI, e.g. "Tech lead". The person's name comes from LORE.people. */
  role: string;
  onProject: boolean;
  /** Colours for the generated top-down office sprite. */
  colors: { hair: number; skin: number; top: number };
}

export const PEOPLE: Record<PersonId, PersonDef> = {
  techlead: { id: 'techlead', role: 'Tech lead', onProject: true, colors: { hair: 0x2b2b2b, skin: 0xe0a982, top: 0x3f6e8c } },
  pm: { id: 'pm', role: 'Prosjektleder', onProject: true, colors: { hair: 0x8a4b2a, skin: 0xf1c29b, top: 0x8c3f5e } },
  customer: { id: 'customer', role: 'Kunden', onProject: true, colors: { hair: 0x9a9a9a, skin: 0xe8b48f, top: 0x4a4a5a } },
  chatty: { id: 'chatty', role: 'Den pratsomme kollegaen', onProject: false, colors: { hair: 0xc9762e, skin: 0xf3c7a2, top: 0x6c8c3f } },
  otherproject: { id: 'otherproject', role: 'Kollega på et annet prosjekt', onProject: false, colors: { hair: 0x3b2a1e, skin: 0xb9805a, top: 0x5e5aa8 } },
  hr: { id: 'hr', role: 'HR', onProject: false, colors: { hair: 0x1e1e1e, skin: 0xf0c4a0, top: 0xc98a3a } },
  // Matches thorvald.png: brown swept hair, glasses, moustache, blue blazer over an open white shirt.
  thorvald: { id: 'thorvald', role: 'Sjefen', onProject: false, colors: { hair: 0x9a5a2e, skin: 0xf0b48c, top: 0x3a5590 } },
};
