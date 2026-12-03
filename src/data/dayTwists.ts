import type { NpcId } from '../core/types';

/**
 * "Dagens vri": one thing that is different today, announced on the black
 * screen before the day starts. Every effect is optional, so a twist is just a
 * title, a sentence and the numbers it changes.
 */
export interface DayTwistEffects {
  /** One random colleague sees further all day (size from BALANCE.dayFovBoost). */
  watcher?: boolean;
  /** Off-project colleagues who are not in the office today. */
  absent?: NpcId[];
  /** Multiplier on Thorvald's walking speed. */
  thorvaldSpeed?: number;
  /** Multiplier on how often boosters appear (2 = twice as often). */
  boosterSpawn?: number;
  /** Multiplier on the wait before a helped person has a new issue (0.5 = half the wait). */
  issueCooldown?: number;
  /** Multiplier on how fast the progress bar drains. */
  drain?: number;
  /** Multiplier on the progress a solved issue gives. */
  gain?: number;
  /** Deadline hour instead of 16. */
  endHour?: number;
}

export interface DayTwist {
  id: string;
  /** Shown in capitals after "DAGENS VRI:". Keep it under ~22 characters. */
  title: string;
  /** One or two short sentences. "{navn}" becomes the watcher's name. */
  text: string;
  effects: DayTwistEffects;
}

export const DAY_TWISTS: DayTwist[] = [
  {
    id: 'watcher',
    title: 'Øyne i nakken',
    text: '{navn} følger ekstra godt med i dag. Hold deg unna synsfeltet.',
    effects: { watcher: true },
  },
  {
    id: 'teambuilding',
    title: 'Teambuilding',
    text: 'Kjetil, Silje og Hege er på teambuilding. Thorvald har fått ekstra god tid til å gå runder.',
    effects: { absent: ['chatty', 'otherproject', 'hr'], thorvaldSpeed: 1.35 },
  },
  {
    id: 'early-deadline',
    title: 'Fristen er flyttet',
    text: 'Kunden vil ha leveransen klokka 15. Til gjengjeld teller hvert issue litt mer.',
    effects: { endHour: 15, gain: 1.2 },
  },
  {
    id: 'sprint-end',
    title: 'Siste dag i sprinten',
    text: 'Alle vil ha sakene sine lukket. Issues kommer dobbelt så fort, men kravene endres oftere.',
    effects: { issueCooldown: 0.5, drain: 1.15 },
  },
  {
    id: 'canteen',
    title: 'Kantina rydder lageret',
    text: 'Det ligger kaffe, pizza og gummiender overalt i dag. Forsyn deg.',
    effects: { boosterSpawn: 2 },
  },
  {
    id: 'good-mood',
    title: 'Thorvald er i godt humør',
    text: 'Han har vunnet i firmalotteriet og rusler rolig rundt. Kunden merker det og maser mer.',
    effects: { thorvaldSpeed: 0.6, drain: 1.1 },
  },
];
