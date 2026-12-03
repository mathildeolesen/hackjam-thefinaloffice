import type { MinigameKey, NpcId } from '../core/types';

export interface MinigameDef {
  key: MinigameKey;
  title: string;
  /** Phaser scene key. */
  sceneKey: string;
  /** What the player does (from the idea doc). */
  description: string;
  /** What level 3 means. */
  level3: string;
  /** What the IQ hint shows. */
  hint: string;
}

export const MINIGAMES: Record<MinigameKey, MinigameDef> = {
  'which-final': {
    key: 'which-final',
    title: 'Hvilken er final?',
    sceneKey: 'mg-which-final',
    description: 'Pek ut den nyeste filen blant final, final_v2 og final_FINAL.',
    level3: 'Flere filer med likere navn.',
    hint: 'Noen av de gale filene er grået ut.',
  },
  'name-version': {
    key: 'name-version',
    title: 'Døp versjonen',
    sceneKey: 'mg-name-version',
    description: 'Tast filnavnet på den nye «endelige» versjonen uten skrivefeil.',
    level3: 'Lengre navn, som final_v2_FINAL_ekte.',
    hint: 'Neste tegn lyser opp.',
  },
  rollback: {
    key: 'rollback',
    title: 'Rull tilbake',
    sceneKey: 'mg-rollback',
    description: 'Bla bakover i versjonshistorikken til den siste versjonen som virket.',
    level3: 'Lengre historikk.',
    hint: 'Versjoner som helt sikkert er ødelagt, er merket.',
  },
  'find-bug': {
    key: 'find-bug',
    title: 'Finn buggen',
    sceneKey: 'mg-find-bug',
    description: 'Pek ut linjen med feil i en kodesnutt før tiden går ut.',
    level3: 'Flere bugs i lengre kode.',
    hint: 'Området der buggen ligger, lyser svakt.',
  },
  'fix-tests': {
    key: 'fix-tests',
    title: 'Fiks testene',
    sceneKey: 'mg-fix-tests',
    description: 'Trykk røde tester grønne før bygget feiler.',
    level3: 'Flere tester som kommer fortere.',
    hint: 'Neste test som blir rød, blinker på forhånd.',
  },
  'merge-conflict': {
    key: 'merge-conflict',
    title: 'Merge-konflikt',
    sceneKey: 'mg-merge-conflict',
    description: 'Velg riktig versjon av hver linje til koden henger sammen.',
    level3: 'Flere konflikter.',
    hint: 'Første linje er løst på forhånd.',
  },
  'code-review': {
    key: 'code-review',
    title: 'Kodegjennomgang',
    sceneKey: 'mg-code-review',
    description: 'Godkjenn eller avvis kodelinjer som ruller forbi.',
    level3: 'Raskere rulling og lurere feil.',
    hint: 'Linjer med feil har en liten rød prikk.',
  },
  'ship-final': {
    key: 'ship-final',
    title: 'Lever final-versjonen',
    sceneKey: 'mg-ship-final',
    description: 'Trykk på knappen akkurat når alle testene er grønne.',
    level3: 'Kortere tidsvindu.',
    hint: 'En nedtelling viser når testene blir grønne.',
  },
  'space-shooter': {
    key: 'space-shooter',
    title: 'Romskyter: Finn buggen',
    sceneKey: 'mg-space-shooter',
    description: 'Skyt ned bugs før de når den endelige versjonen.',
    level3: 'Flere og raskere bugs.',
    hint: 'Bugs som er på vei til å slippe gjennom, blinker.',
  },
};

/** Which minigames each project person hands out. Off-project people hand out none. */
export const ISSUES_BY_GIVER: Partial<Record<NpcId, MinigameKey[]>> = {
  techlead: ['code-review', 'merge-conflict', 'fix-tests'],
  pm: ['which-final', 'name-version'],
  customer: ['find-bug', 'rollback', 'ship-final'],
};
