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
  /** First-time tutorial: short steps shown before the timer starts. */
  howTo: string[];
}

export const MINIGAMES: Record<MinigameKey, MinigameDef> = {
  'which-final': {
    key: 'which-final',
    title: 'Hvilken er final?',
    sceneKey: 'mg-which-final',
    description: 'Åpne filen som sist ble endret.',
    level3: 'Flere filer med likere navn.',
    hint: 'Noen av de gale filene er grået ut.',
    howTo: [
      'Finn nyeste dato og klokkeslett under «Endret».',
      'Velg fila med piltastene og Enter, eller klikk på den.',
      'Åpner du feil fil, feiler oppgaven.',
    ],
  },
  'name-version': {
    key: 'name-version',
    title: 'Døp versjonen',
    sceneKey: 'mg-name-version',
    description: 'Skriv filnavnet du ser i feltet.',
    level3: 'Lengre navn, som final_v2_FINAL_ekte.',
    hint: 'Neste tegn lyser opp.',
    howTo: [
      'Start fra venstre. Riktige tegn blir grønne.',
      'Skriv fram til filtypen. Den er allerede fylt inn.',
      'Feil tast koster 1 sekund, så ta det rolig.',
    ],
  },
  rollback: {
    key: 'rollback',
    title: 'Rull tilbake',
    sceneKey: 'mg-rollback',
    description: 'Rull tilbake til det nyeste grønne bygget.',
    level3: 'Lengre historikk.',
    hint: 'Versjoner som helt sikkert er ødelagt, er merket.',
    howTo: [
      'Start øverst, der de nyeste commitene ligger.',
      'Velg med piltastene, og trykk Space for å teste bygget.',
      'Trykk Enter på den første grønne du finner ovenfra.',
    ],
  },
  'find-bug': {
    key: 'find-bug',
    title: 'Finn buggen',
    sceneKey: 'mg-find-bug',
    description: 'Finn linjene som passer med bug-rapporten.',
    level3: 'Flere bugs i lengre kode.',
    hint: 'Området der buggen ligger, lyser svakt.',
    howTo: [
      'Les bug-rapporten til høyre. Den sier hva du skal se etter.',
      'Finn linja som passer. Bruk piltastene og Enter, eller klikk.',
      'Gjenta for hver bug. Feil linje koster 2 sekunder.',
    ],
  },
  'fix-tests': {
    key: 'fix-tests',
    title: 'Fiks testene',
    sceneKey: 'mg-fix-tests',
    description: 'Fiks nok røde tester til at bygget går gjennom.',
    level3: 'Flere tester som kommer fortere.',
    hint: 'Neste test som blir rød, blinker på forhånd.',
    howTo: [
      'Røde tester har en lunte som krymper.',
      'Trykk tallet til en rød test, eller klikk før lunta går ut.',
      'Treffer du en grønn test, mister du 1 sekund.',
    ],
  },
  'merge-conflict': {
    key: 'merge-conflict',
    title: 'Merge-konflikt',
    sceneKey: 'mg-merge-conflict',
    description: 'Match navnet som er markert i gult.',
    level3: 'Flere konflikter, og navn som nesten er like.',
    hint: 'Første linje er løst på forhånd.',
    howTo: [
      'Se etter det gule navnet over de to alternativene.',
      'Velg linja med akkurat det navnet. Bruk ←/→, A/D eller klikk.',
      'Gjør det samme for hver konflikt. Feil valg koster 2 sekunder.',
    ],
  },
  'code-review': {
    key: 'code-review',
    title: 'Kodegjennomgang',
    sceneKey: 'mg-code-review',
    description: 'Følg sjekklista før linja når merge-streken.',
    level3: 'Flere regler, og linjer som ligner på regelbrudd.',
    hint: 'En rød firkant viser en linje du skal avvise.',
    howTo: [
      'Les sjekklista før du starter. Den vises også underveis.',
      'Avvis regelbrudd med R eller →. Godkjenn resten med A eller ←.',
      'Rød firkant = avvis. Med lavere IQ kan umerkede linjer også ha feil.',
    ],
  },
  'ship-final': {
    key: 'ship-final',
    title: 'Lever final-versjonen',
    sceneKey: 'mg-ship-final',
    description: 'Lever akkurat når alle testene er grønne.',
    level3: 'Kortere tidsvindu.',
    hint: 'En nedtelling viser når testene blir grønne.',
    howTo: [
      'Følg med mens testene bytter mellom FAIL og PASS.',
      'Når alle viser PASS, trykk Space, Enter eller LEVER.',
      'Leverer du med én rød test, feiler oppgaven.',
    ],
  },
  'space-shooter': {
    key: 'space-shooter',
    title: 'Romskyter: Finn buggen',
    sceneKey: 'mg-space-shooter',
    description: 'Skyt ned nok bugs før de slipper gjennom til prod.',
    level3: 'Flere og raskere bugs.',
    hint: 'Bugs som er på vei til å slippe gjennom, blinker.',
    howTo: [
      'Flytt skipet med A/D eller piltastene.',
      'Hold Space for å skyte, eller sikt og klikk med musa.',
      'Hver bug som krysser prod-linja koster et liv.',
    ],
  },
};

/** First-time explanation of the Thorvald/ChatGPT twist. */
export const TWIST_HOW_TO: string[] = [
  'Hold Space mens Thorvald ser bort.',
  'Slipp Space når «Hm?» dukker opp, før han ser deg.',
  'Du kan også løse oppgaven selv.',
];

/** Which minigames each project person hands out. Off-project people hand out none. */
export const ISSUES_BY_GIVER: Partial<Record<NpcId, MinigameKey[]>> = {
  techlead: ['code-review', 'merge-conflict', 'fix-tests'],
  pm: ['which-final', 'name-version', 'ship-final'],
  customer: ['find-bug', 'rollback', 'ship-final'],
};
