import type { StoryState } from './rules.js';

export type TurnPhase = 'collecting' | 'resolving' | 'reviewing' | 'narrating' | 'settled';

export interface EndingCheck {
  reached: boolean;
  endingId?: string;
}

export interface StoryHarness<S extends StoryState = StoryState> {
  phase(): TurnPhase;
  advance(event: TurnEvent): StoryHarness<S>;
  isSettled(): boolean;
  checkEnding(): EndingCheck;
}

export type TurnEvent =
  | { type: 'actions_collected' }
  | { type: 'resolved' }
  | { type: 'review_passed' }
  | { type: 'review_failed' }
  | { type: 'review_exhausted' }
  | { type: 'narrated' };
