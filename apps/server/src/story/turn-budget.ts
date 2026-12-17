// Referee calls include the semantic critic and transport retries. Reserve one
// call for narration. The store enforces the same ceilings across restarts.
export const turnBudget = {
  seconds: 45,
  directorMs: 12_000,
  revisions: 2,
  referee: 7,
  narration: 1,
} as const;

export function modelAttemptLimit(reviewed: boolean, phase: import('./model.js').ModelAttempt['phase']) {
  return phase === 'referee' && !reviewed ? 2 : turnBudget[phase];
}
