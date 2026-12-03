import type { BoosterId, CharacterId, MinigameKey, NpcId, RandomEventId } from '../core/types';

// All story text in the game. Norwegian (bokmål). Keep the exported SHAPE
// stable: scenes import these fields directly. The same lore lives in a
// readable form in docs/LORE.md; keep the two in step.

export interface PersonLore {
  name: string;
  /** One line that introduces the person, shown e.g. in the intro or a tooltip. */
  intro: string;
  /** Lines used when the person interrupts the player. */
  interruptLines: string[];
  /**
   * What the person says when handing over an issue, per minigame they give out
   * (project people only; empty for the others).
   */
  issueLines: Partial<Record<MinigameKey, string[]>>;
}

/** One of the two consultants the player did not pick. They help instead of interrupting. */
export interface TeammateLore {
  /** Said when they help you. */
  helpLines: string[];
  /** Said when you ask again too soon. */
  busyLines: string[];
}

export interface Lore {
  company: { name: string; tagline: string };
  /** Short paragraphs shown on the title screen under "Om spillet". */
  premise: string[];
  characters: Record<CharacterId, { bio: string; quote: string }>;
  thorvald: {
    name: string;
    title: string;
    /** Onboarding on day 1, one line per dialogue box. */
    onboarding: string[];
    /** When Thorvald catches the player in the office (conversation). */
    checkInLines: string[];
    /** When Thorvald catches the player using ChatGPT in a minigame. */
    caughtLines: string[];
  };
  people: Record<NpcId, PersonLore>;
  /** The playable consultants, when they are colleagues in the office instead of the player. */
  teammates: Record<CharacterId, TeammateLore>;
  /** Shown on the black screen between days, indexed by day - 1 and cycled. */
  dayIntros: string[];
  /** Shown when a day is won (the version was delivered). */
  dayWon: string[];
  gameOver: { empty: string[]; time: string[] };
  /** Lines when the player says no. */
  sayNo: { respected: string[]; overruled: string[] };
  events: Record<RandomEventId, { title: string; text: string }>;
  boosters: Record<BoosterId, { flavor: string }>;
  minigames: Record<MinigameKey, { flavor: string }>;
}

export const LORE: Lore = {
  company: {
    name: 'Endelig Konsult AS',
    tagline: 'Vi leverer den endelige versjonen. Igjen.',
  },
  premise: [
    'Hos Endelig Konsult AS skal den endelige versjonen leveres før klokka 16. Hver dag. Den blir aldri endelig.',
    'final, final_v2, final_v2_FINAL, final_v2_FINAL_ekte ... Kravene endres raskere enn du rekker å committe.',
    'Løs issues, unngå møter, gjem deg under pulten, og si nei når du tør. Thorvald venter på leveransen.',
  ],
  characters: {
    blazej: {
      bio: 'Raskest fra pulten til kaffemaskinen. Leser ikke dokumentasjonen, men fikser tre ting før noen rekker å spørre.',
      quote: 'Hint? Jeg rakk det før hintet lastet.',
    },
    mathilde: {
      bio: 'Ser buggen før den er skrevet. Så høflig at folk blir stående og prate, og hun klarer ikke å avbryte dem.',
      quote: 'Selvfølgelig har jeg tid! ...Har jeg tid?',
    },
    torstein: {
      bio: 'Sier nei til møter, kravendringer og Thorvald, og slipper unna. Går i et tempo han kaller «bærekraftig».',
      quote: 'Nei. Det kunne vært en e-post.',
    },
  },
  thorvald: {
    name: 'Thorvald',
    title: 'Sjefen',
    onboarding: [
      'Velkommen til Endelig Konsult! Jeg er Thorvald. Sjefen. Det er jeg som lover kunden ting.',
      'Gå bort til folkene på prosjektet og trykk E. De har issues som må løses. Mange issues.',
      'Den grønne baren der oppe er den endelige versjonen. Den skal være full før klokka 16!',
      'Den synker hele tiden, for kravene endres. Det er ikke min feil. Det er kunden. Stort sett.',
      'Går baren tom, eller blir klokka 16 før du leverer, er det drittjobb på deg. Ingen diskusjon.',
      'Ser du kaffe, pizza eller en gummiand på gulvet? Plukk det opp. Det hjelper.',
      'Kommer noen for å prate, kan du gjemme deg under pulten med Space. Jeg har ikke sagt det.',
      'Eller trykk N for å si nei. Det virker ikke på meg. Lykke til med final_v2!',
    ],
    checkInLines: [
      'Er den endelige versjonen ferdig snart? Kunden spør. Jeg spør. Alle spør.',
      'Hvordan går det med final? Final_v2? Den som er nyest, altså!',
      'Jeg har lovet kunden at den er ferdig «om litt». Hvor lenge er litt?',
      'Bare en rask statusoppdatering: er den grønn? Hvorfor er den ikke grønn?!',
      'Er dette den ekte endelige versjonen, eller den endelige endelige?',
      'Hvis du har tid til å gå rundt, har du tid til å levere. Er den ferdig?',
    ],
    caughtLines: [
      'Bruker du ChatGPT?! Kunden betaler for DIN hjerne, ikke en chatbot sin!',
      'Jeg så den fanen! Lukk den, og skriv koden selv som en ekte konsulent!',
      'ChatGPT? I MITT prosjekt? Den skrev final_v3 uten å spørre meg!',
      'Hvis maskinen gjør jobben, hva fakturerer vi kunden for? Lukk den!',
    ],
  },
  people: {
    techlead: {
      name: 'Gunnar',
      intro: 'Tech lead. Har tegnet arkitekturen på en tavle ingen får lov til å viske ut.',
      interruptLines: [
        'Har du fem minutter? Jeg skal bare forklare hvorfor vi har tre lag med abstraksjon.',
        'Egentlig burde alt være mikrotjenester. La meg tegne det for deg. Fra begynnelsen.',
        'Visste du at vi bruker event sourcing? Nei? Da må jeg ta det fra 2014.',
        'Før du committer: har du lest arkitekturdokumentet? Alle 84 sidene?',
        'Jeg har en tanke om hexagonal arkitektur. Den tar omtrent et kvarter å forklare.',
        'Vi skal kanskje skrive om alt i Rust. Ikke nå. Men la meg forklare hvorfor.',
      ],
      issueLines: {
        'code-review': [
          'PR-en din har 47 kommentarer. Det meste er stil, men noe er viktig.',
          'Kan du se over PR-en min? Den er liten. Bare 2000 linjer.',
        ],
        'merge-conflict': [
          'Merge-konflikt i konfigfila. Begge versjonene heter «endelig». Lykke til.',
          'Main er rød igjen. Noen merget rett til main. Jeg nevner ingen navn. Det var deg.',
        ],
        'fix-tests': [
          'Testene feiler på final_v2. De passerte på final. Jeg vet ikke hvorfor. Fiks det.',
          'Testene er røde. De var grønne før du kom på jobb. Tilfeldig? Neppe.',
        ],
      },
    },
    pm: {
      name: 'Ingrid',
      intro: 'Prosjektleder. Har et møte om møtet, og en Jira-sak om Jira-sakene.',
      interruptLines: [
        'Har du et lite øyeblikk? Jeg har satt opp et møte om hvorfor vi har så mange møter.',
        'Kan vi ta en rask synk? Det er bare en time. Kunne vært en e-post, men da leser ingen den.',
        'Jeg trenger et estimat. Ikke et ærlig ett, bare et som passer i Gantt-diagrammet.',
        'Standupen varte i 45 minutter i dag. Kan vi ta en oppfølging på det?',
        'Har du oppdatert statusen i Jira? Og i Excel? Og på tavla? Og i Teams?',
        'Vi må snakke om burndown-grafen. Den går feil vei. Eller er det oss?',
      ],
      issueLines: {
        'which-final': [
          'Kunden finner ikke den siste versjonen. Kan du peke ut hvilken som er final?',
          'Denne saken har ligget «nesten ferdig» i tre sprinter. Kan du lukke den?',
        ],
        'name-version': [
          'Vi trenger et nytt filnavn til leveransen. Noe som høres veldig endelig ut.',
          'Thorvald har lovet kunden noe. Jeg vet ikke hva. Kan du se på denne?',
        ],
        'ship-final': [
          'Jeg har skrevet «levert» i statusrapporten. Kan du gjøre det sant?',
          'Alt er visst grønt nå. Trykk på knappen før noen ombestemmer seg.',
        ],
      },
    },
    customer: {
      name: 'Rune',
      intro: 'Kunden. Vet ikke helt hva han vil ha, men vet at det ikke er det han fikk.',
      interruptLines: [
        'Bare en liten endring: kan knappen være blå? Og gjøre noe helt annet?',
        'Vi har snakket internt, og vi vil egentlig ha det slik det var i final_v1.',
        'Sjefen min så en app på flyet. Kan vår også gjøre det? Til i dag?',
        'Jeg vet vi godkjente kravene, men nå har vi lest dem. Kan vi endre litt?',
        'Det er ikke en ny funksjon, det er en presisering. Den er bare veldig stor.',
        'Kan det være klart til demo klokka tre? Det er bare en liten ting. Tror jeg.',
      ],
      issueLines: {
        'find-bug': [
          'Det virker ikke. Jeg vet ikke hva som ikke virker, men det virker ikke.',
          'Det står «undefined» på forsiden. Er det en del av designet?',
        ],
        rollback: [
          'Den gamle versjonen var bedre. Kan dere gå tilbake til den? Den som virket?',
          'I går virket alt. I dag virker ingenting. Kan vi få tilbake i går?',
        ],
        'ship-final': [
          'Vi må ha den endelige versjonen ut i produksjon. Nå. Før lunsj helst.',
          'Sjefen min spør om den er levert. Jeg har sagt ja. Er den det?',
        ],
      },
    },
    chatty: {
      name: 'Kjetil',
      intro: 'Kollega. Har alltid tid til en prat, særlig når du ikke har det.',
      interruptLines: [
        'Hei! Hvilken versjon er egentlig den siste? final_v2 eller final_v2_FINAL?',
        'Jeg fant en fil som heter final_ekte_denne. Er den nyere enn final_v3?',
        'Har du sett at noen har laget final_v2_FINAL_kopi (2)? Er det din?',
        'Visste du at vi har sju filer som heter final? Jeg har telt. To ganger.',
        'Apropos versjoner: har du hørt om semantisk versjonering? Noen burde prøve det.',
        'Kaffemaskinen er visst final_v4 nå. Den gamle var bedre. Som alt.',
      ],
      issueLines: {},
    },
    otherproject: {
      name: 'Silje',
      intro: 'Kollega på et annet prosjekt. Hennes final-versjon er visst ferdig. Visst.',
      interruptLines: [
        'Se her! Vår final-versjon er levert. Bare én versjon. Helt ferdig. Ikke misunnelig?',
        'Vi bruker trunk-based development og leverer ti ganger om dagen. Dere da?',
        'Kunden vår sa «takk, perfekt». Har det skjedd hos dere noen gang?',
        'Vi har 100 % testdekning. Vil du se dashboardet? Det er grønt. Alt sammen.',
        'Vi kalte vår versjon 1.0.0. Bare sånn. Uten final i navnet. Modig, sant?',
        'Vil du se demoen vår? Den tar bare et kvarter. Den er veldig ferdig.',
      ],
      issueLines: {},
    },
    hr: {
      name: 'Hege',
      intro: 'HR. Bryr seg veldig om trivselen din, særlig i form av skjemaer.',
      interruptLines: [
        'Har du fylt ut medarbeiderundersøkelsen? Den tar bare 40 minutter. Fristen er nå.',
        'På en skala fra 1 til 10: hvor stresset er du? Du må svare i skjemaet.',
        'Husk at trivsel er obligatorisk! Det er et skjema for det også.',
        'Vi har innført en stille time for fokus. Kan jeg fortelle deg om den? Lenge?',
        'Har du registrert timene dine? Alle sammen? Også de fra i går klokka 23?',
        'Undersøkelsen er anonym. Men jeg ser at du ikke har svart.',
      ],
      issueLines: {},
    },
  },
  teammates: {
    blazej: {
      helpLines: [
        'Kaffe? Jeg løp og hentet. Tok fire sekunder.',
        'Her, ta min. Jeg har drukket seks allerede.',
        'Dobbel espresso. Nå går du nesten like fort som meg.',
      ],
      busyLines: ['Vent litt, kaffemaskinen starter på nytt.', 'Jeg har akkurat løpt. Gi meg et halvt minutt.'],
    },
    mathilde: {
      helpLines: [
        'Lån gummianda mi. Den har allerede lest koden.',
        'Ta anda. Forklar problemet til den, så ser du svaret selv.',
        'Jeg har lest oppgaven din. Anda vet hva du skal se etter.',
      ],
      busyLines: ['Anda er opptatt. Kjetil forklarer den noe.', 'Jeg sitter i et møte jeg ikke klarte å si nei til.'],
    },
    torstein: {
      helpLines: [
        'Lån hodetelefonene mine. Ingen prater til en med hodetelefoner.',
        'Ta disse. Spør noen likevel, peker du bare på øret.',
        'Hodetelefoner på. Det er et nei uten at du må si det.',
      ],
      busyLines: ['Nei. Altså, ikke ennå. Kom tilbake om litt.', 'Jeg bruker dem selv nå. Ingrid er i nærheten.'],
    },
  },
  dayIntros: [
    'Mandag. Kunden har hatt helg til å tenke. Det er aldri bra.',
    'Tirsdag. final_v2 er nesten klar. Nesten.',
    'Onsdag. Thorvald har vært på frokostseminar om KI. Han har ideer.',
    'Torsdag. Ingen husker lenger hvilken versjon som er produksjon.',
    'Fredag. Ingen deploy på fredag. Bortsett fra i dag. Fordi kunden.',
    'Mandag igjen. Noen har laget final_v2_FINAL_ekte_mandag. Det var ikke deg. Tror du.',
    'Tirsdag. Sprinten er forlenget, fristen er ikke det.',
    'En ny dag. En ny endelig versjon. Den forrige var visst ikke endelig likevel.',
  ],
  dayWon: [
    'Levert! Kunden sier «takk, men ...». Det er i morgen sitt problem.',
    'Den endelige versjonen er ute. Endelig. Inntil i morgen.',
    'Grønt bygg, glad kunde, stille Thorvald. Nyt det mens det varer.',
    'Leveransen gikk gjennom. Thorvald tar æren. Du tar en kaffe.',
    'final er i produksjon. Kunden har allerede sendt en e-post med emnet «små justeringer».',
  ],
  gameOver: {
    empty: [
      'Progressbaren gikk tom. Kravene vant. Velkommen til drittjobben.',
      'Det er ingenting igjen av den endelige versjonen. Bare en README og en drøm.',
      'Kunden endret alt én gang for mye. Thorvald peker på deg.',
      'Versjonen er så lite ferdig at den heter final_v0 nå. Drittjobb.',
    ],
    time: [
      'Klokka ble 16. Kunden fikk en PowerPoint i stedet. Drittjobb på deg.',
      'Fristen gikk ut. Thorvald har lovet ny leveranse «i morgen tidlig». Av deg.',
      'Klokka 16:00:01. Thorvald står allerede ved pulten din.',
      'Tiden er ute. Den endelige versjonen blir visst final_v2_FINAL_sent.',
    ],
  },
  sayNo: {
    respected: [
      'Ok, ok. Jeg sender en e-post i stedet.',
      'Greit. Jeg tar det med noen andre. Eller ingen.',
      'Respekt. Vi tar det i neste sprint.',
      'Ja, du har jo en leveranse. Lykke til med final!',
    ],
    overruled: [
      'Nei? Det tar bare to minutter! Altså, et kvarter.',
      'Du sa visst noe, men uansett: som jeg sa ...',
      'Jeg har allerede booket møtet. Det er i kalenderen din nå.',
      'Nei er ikke et estimat. Hør her ...',
    ],
  },
  events: {
    'scope-change': {
      title: 'Kravendring',
      text: 'Kunden har lest kravene på nytt. Den endelige versjonen er ikke endelig lenger.',
    },
    'build-broken': {
      title: 'Bygget feiler',
      text: 'Noen pushet rett til main. Ingen kan starte noe før bygget er grønt.',
    },
    'customer-visit': {
      title: 'Kundebesøk',
      text: 'Kunden er på kontoret. Alle ser travle ut og følger med på deg.',
    },
  },
  boosters: {
    coffee: { flavor: 'Svart, sterk og tre timer gammel. Perfekt.' },
    headphones: { flavor: 'Universelt tegn for «ikke snakk til meg». Virker nesten alltid.' },
    rubberduck: { flavor: 'Forklar problemet til anda. Anda vet svaret. Anda sier ingenting.' },
    ctrlz: { flavor: 'Det skjedde aldri. Ingen så noe.' },
    pizza: { flavor: 'Thorvald har bestilt overtidspizza. Det betyr at du ikke går hjem ennå.' },
  },
  minigames: {
    'which-final': { flavor: 'final, final_v2, final_FINAL. En av dem er den ekte. Kanskje.' },
    'name-version': { flavor: 'Gi den nye versjonen et navn som høres ekstra endelig ut.' },
    rollback: { flavor: 'Den gamle versjonen virket. Finn den før kunden merker noe.' },
    'find-bug': { flavor: 'Koden virket på min maskin. Den virker ikke på kundens.' },
    'fix-tests': { flavor: 'Testene var grønne i går. Ingen har endret noe. Påstår de.' },
    'merge-conflict': { flavor: 'To utviklere, én fil, begge kalte endringen sin «final».' },
    'code-review': { flavor: 'LGTM? Les koden først. Thorvald ser deg kanskje.' },
    'ship-final': { flavor: 'Alt er grønt. Trykk på knappen før noen endrer kravene.' },
    'space-shooter': { flavor: 'Bugsene er på vei mot produksjon. Skyt dem ned først.' },
  },
};

/** Lines not used yet, per list: every line comes up once before any of them repeats. */
const unused = new WeakMap<string[], number[]>();
const lastPicked = new WeakMap<string[], number>();

/**
 * Pick a line from a list. With an index it cycles safely for any number;
 * without one it draws at random, but never the same line twice in a row and
 * never a repeat before the whole list has been used.
 */
export function pickLine(lines: string[], index?: number): string {
  if (lines.length === 0) return '';
  if (index !== undefined) return lines[((index % lines.length) + lines.length) % lines.length];
  let bag = unused.get(lines);
  if (!bag || bag.length === 0) {
    bag = lines.map((_, i) => i);
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    // The refilled bag must not start with the line that was just used.
    const last = bag.length - 1;
    if (bag.length > 1 && bag[last] === lastPicked.get(lines)) [bag[0], bag[last]] = [bag[last], bag[0]];
    unused.set(lines, bag);
  }
  const i = bag.pop()!;
  lastPicked.set(lines, i);
  return lines[i];
}
