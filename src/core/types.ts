// Shared types for The Final Office. Owned by the integrator: do not change
// these shapes from a feature agent; add new types in your own files instead.

export type Level = 1 | 2 | 3;
export type HintLevel = 'none' | 'one' | 'all';
export type Tier = 'low' | 'mid' | 'high';

export type CharacterId = 'torstein' | 'blazej' | 'mathilde';
export type DifficultyId = 'easy' | 'normal' | 'hard';

export type MinigameKey =
  | 'which-final'
  | 'name-version'
  | 'rollback'
  | 'find-bug'
  | 'fix-tests'
  | 'merge-conflict'
  | 'code-review'
  | 'ship-final'
  | 'space-shooter';

/** Office people other than the boss. */
export type NpcId = 'techlead' | 'pm' | 'customer' | 'chatty' | 'otherproject' | 'hr';
export type PersonId = NpcId | 'thorvald';

export type BoosterId = 'coffee' | 'headphones' | 'rubberduck' | 'ctrlz' | 'pizza';
export type RandomEventId = 'scope-change' | 'build-broken' | 'customer-visit';

export type MinigameFailReason = 'timeout' | 'mistake' | 'caught';

export interface MinigameResult {
  success: boolean;
  reason?: MinigameFailReason;
}

/** Data every minigame scene receives in init(). */
export interface MinigameLaunchData {
  key: MinigameKey;
  level: Level;
  /** How many hints the player gets: none, the first one only, or all of them. */
  hint: HintLevel;
  /** Seconds before the minigame is lost on time. */
  timeLimit: number;
  /** The Thorvald/ChatGPT twist is layered on top (only merge-conflict and code-review). */
  twist: 'thorvald' | null;
  /** Who gave the issue, e.g. "Kari (Tech lead)". */
  giverLabel: string;
  /** First name of the giver and what they said when handing the issue over (shown in the header). */
  giverName?: string;
  issueLine?: string;
  issueNumber: number;
  onComplete: (result: MinigameResult) => void;
}

export interface ConversationState {
  personId: PersonId;
  name: string;
  line: string;
  remaining: number;
  total: number;
  /** null: not tried yet; 'respected' or 'overruled' after the player said no. */
  sayNo: null | 'respected' | 'overruled';
}

export interface ActiveTimed<T extends string> {
  id: T;
  remaining: number;
  total: number;
}

export type DayEndReason = 'delivered' | 'empty' | 'time';

export interface DayEndedPayload {
  won: boolean;
  reason: DayEndReason;
}

export interface RunSummary {
  characterId: CharacterId;
  difficultyId: DifficultyId;
  reason: DayEndReason;
  dayReached: number;
  lastFilename: string;
  score: number;
  record: number;
  newRecord: boolean;
  tasksDone: number;
}
