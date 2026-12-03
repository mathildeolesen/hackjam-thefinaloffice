import { WhichFinalMinigame } from './WhichFinal';
import { NameVersionMinigame } from './NameVersion';
import { RollbackMinigame } from './Rollback';
import { FindBugMinigame } from './FindBug';
import { FixTestsMinigame } from './FixTests';
import { MergeConflictMinigame } from './MergeConflict';
import { CodeReviewMinigame } from './CodeReview';
import { ShipFinalMinigame } from './ShipFinal';
import { SpaceShooterMinigame } from './SpaceShooter';

/** All minigame scene classes, registered in main.ts after the HUD (so they render on top). */
export const MINIGAME_SCENES = [
  WhichFinalMinigame,
  NameVersionMinigame,
  RollbackMinigame,
  FindBugMinigame,
  FixTestsMinigame,
  MergeConflictMinigame,
  CodeReviewMinigame,
  ShipFinalMinigame,
  SpaceShooterMinigame,
];
