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
    description: 'Pek ut den nyeste filen blant final, final_v2 og final_FINAL.',
    level3: 'Flere filer med likere navn.',
    hint: 'Noen av de gale filene er grået ut.',
    howTo: [
      'Filnavnet lyver: final_FINAL er ikke alltid nyest.',
      'Se på «Endret»-kolonnen og finn filen som faktisk er sist endret.',
      'Velg den med piltastene og trykk Enter, eller klikk på den. Feil fil = feilet.',
    ],
  },
  'name-version': {
    key: 'name-version',
    title: 'Døp versjonen',
    sceneKey: 'mg-name-version',
    description: 'Tast filnavnet på den nye «endelige» versjonen uten skrivefeil.',
    level3: 'Lengre navn, som final_v2_FINAL_ekte.',
    hint: 'Neste tegn lyser opp.',
    howTo: [
      'Det nye filnavnet står øverst på skjermen.',
      'Skriv det tegn for tegn. Riktig tegn blir grønt.',
      'Feil tast koster 1 sekund, så ta det rolig.',
    ],
  },
  rollback: {
    key: 'rollback',
    title: 'Rull tilbake',
    sceneKey: 'mg-rollback',
    description: 'Bla bakover i versjonshistorikken til den siste versjonen som virket.',
    level3: 'Lengre historikk.',
    hint: 'Versjoner som helt sikkert er ødelagt, er merket.',
    howTo: [
      'Den nyeste versjonen er ødelagt. Finn den nyeste som fortsatt virker.',
      'Velg en commit og trykk Space for å kjøre bygget: da ser du om den er grønn eller rød.',
      'Står du på den nyeste grønne, trykker du Enter for å rulle tilbake. Feil commit = feilet.',
    ],
  },
  'find-bug': {
    key: 'find-bug',
    title: 'Finn buggen',
    sceneKey: 'mg-find-bug',
    description: 'Finn linjene bug-rapporten peker på, før tiden går ut.',
    level3: 'Flere bugs i lengre kode.',
    hint: 'Området der buggen ligger, lyser svakt.',
    howTo: [
      'Bug-rapporten til høyre sier hva du skal se etter, for eksempel «<=» eller et bestemt navn.',
      'Finn linja der det står. Velg den med piltastene og trykk Enter, eller klikk på den.',
      'Feil linje koster 2 sekunder.',
    ],
  },
  'fix-tests': {
    key: 'fix-tests',
    title: 'Fiks testene',
    sceneKey: 'mg-fix-tests',
    description: 'Trykk røde tester grønne før bygget feiler.',
    level3: 'Flere tester som kommer fortere.',
    hint: 'Neste test som blir rød, blinker på forhånd.',
    howTo: [
      'Testene blir røde én etter én, og hver rød test har en lunte som brenner ned.',
      'Trykk tallet til den røde testen (eller klikk på den) før lunta går ut.',
      'Ikke rør grønne tester: det koster 1 sekund. Fiks nok tester for å vinne.',
    ],
  },
  'merge-conflict': {
    key: 'merge-conflict',
    title: 'Merge-konflikt',
    sceneKey: 'mg-merge-conflict',
    description: 'Velg versjonen som bruker samme navn som linja over.',
    level3: 'Flere konflikter, og navn som nesten er like.',
    hint: 'Første linje er løst på forhånd.',
    howTo: [
      'Over hver konflikt står en linje der ett navn er markert i gult.',
      'Velg versjonen som bruker akkurat det navnet. Den andre har et navn som ikke finnes.',
      'Bruk ←/→ eller A/D, eller klikk boksen. Feil valg koster 2 sekunder.',
    ],
  },
  'code-review': {
    key: 'code-review',
    title: 'Kodegjennomgang',
    sceneKey: 'mg-code-review',
    description: 'Avvis kodelinjene som bryter sjekklista. Godkjenn resten.',
    level3: 'Flere regler, og linjer som ligner på regelbrudd.',
    hint: 'Linjer med feil har en liten rød prikk.',
    howTo: [
      'Sjekklista til høyre viser hva som ikke er lov denne gangen, for eksempel console.log.',
      'Avvis linjer som bryter lista (R eller →). Godkjenn alt annet (A eller ←).',
      'Svar før linja passerer streken. For mange feil = feilet.',
    ],
  },
  'ship-final': {
    key: 'ship-final',
    title: 'Lever final-versjonen',
    sceneKey: 'mg-ship-final',
    description: 'Trykk på knappen akkurat når alle testene er grønne.',
    level3: 'Kortere tidsvindu.',
    hint: 'En nedtelling viser når testene blir grønne.',
    howTo: [
      'Testene hopper mellom FAIL og PASS hele tiden.',
      'Vent til ALLE testene er grønne samtidig, og trykk LEVER (Space/Enter eller klikk).',
      'Leverer du med røde tester, feiler du.',
    ],
  },
  'space-shooter': {
    key: 'space-shooter',
    title: 'Romskyter: Finn buggen',
    sceneKey: 'mg-space-shooter',
    description: 'Skyt ned bugs før de når den endelige versjonen.',
    level3: 'Flere og raskere bugs.',
    hint: 'Bugs som er på vei til å slippe gjennom, blinker.',
    howTo: [
      'Bugs kryper nedover mot den endelige versjonen.',
      'Flytt deg med A/D eller piltastene, og skyt med Space (du kan holde den inne).',
      'Skyt ned nok bugs før for mange slipper gjennom til prod.',
    ],
  },
};

/** First-time explanation of the Thorvald/ChatGPT twist. */
export const TWIST_HOW_TO: string[] = [
  'Hold Space, så skriver ChatGPT løsningen for deg.',
  'Slipp Space før Thorvald snur seg! Ser han ChatGPT på skjermen, er du tatt.',
  'Du kan også løse oppgaven selv, som vanlig.',
];

/** Which minigames each project person hands out. Off-project people hand out none. */
export const ISSUES_BY_GIVER: Partial<Record<NpcId, MinigameKey[]>> = {
  techlead: ['code-review', 'merge-conflict', 'fix-tests'],
  pm: ['which-final', 'name-version', 'ship-final'],
  customer: ['find-bug', 'rollback', 'ship-final'],
};
