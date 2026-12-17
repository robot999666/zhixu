import { record } from './experiment.js';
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
  | { type: 'review_passed'; endingId?: string }
  | { type: 'review_failed' }
  | { type: 'review_exhausted'; endingId?: string }
  | { type: 'narrated' };

export function createHarness(): StoryHarness {
  let phase: TurnPhase = 'collecting';
  let endingId: string | undefined;
  const transitions: Record<TurnPhase, Partial<Record<TurnEvent['type'], TurnPhase>>> = {
    collecting: { actions_collected: 'resolving' },
    resolving: { resolved: 'reviewing' },
    reviewing: { review_failed: 'resolving', review_passed: 'narrating', review_exhausted: 'settled' },
    narrating: { narrated: 'settled' },
    settled: {},
  };
  return {
    phase: () => phase,
    isSettled: () => phase === 'settled',
    checkEnding: () => endingId ? { reached: true, endingId } : { reached: false },
    advance(event) {
      const next = transitions[phase][event.type];
      if (!next) throw new Error(`Invalid turn transition: ${phase} / ${event.type}`);
      if (event.type === 'review_passed' || event.type === 'review_exhausted') endingId = event.endingId;
      record('harness', { from: phase, event, to: endingId ? 'settled' : next });
      phase = endingId ? 'settled' : next;
      return this;
    },
  };
}
