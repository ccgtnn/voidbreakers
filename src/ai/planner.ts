import { dispatch, legalActions } from '../engine/index';
import type { Action, CardCatalog, MatchState, PlayerId } from '../engine/index';
import { evaluate } from './evaluate';
import type { Weights } from './weights';

export interface PlannerOptions { budget?: number; depth?: number; width?: number }
interface Node { state: MatchState; first?: Action; score: number }
const rank = (action: Action) => action.type === 'attack' || action.type === 'heroPower'
  ? 0 : action.type === 'playCard' ? 1 : 2;

/** Stable beam ordering also breaks ties between equally valued sequences. */
export function planTurn(state: MatchState, catalog: CardCatalog, player: PlayerId,
  weights: Weights, actions: Action[], options: PlannerOptions = {}): Action {
  const { budget = 2000, depth: maxDepth = 8, width = 6 } = options;
  for (const value of [budget, maxDepth, width]) {
    if (!Number.isSafeInteger(value) || value < 1) throw new RangeError("Planner limits must be positive safe integers");
  }
  const score = (copy: MatchState) => evaluate(copy, catalog, player, weights);
  let beam: Node[] = [{ state, score: score(state) }];
  let best: Node | undefined;
  let completed: Node | undefined;
  // Pending scores guide expansion, but only back up a search with no resolved result.
  let unfinished: Node | undefined;
  const resultAction = () => completed?.first ?? best?.first ?? unfinished?.first ?? actions[0]!;
  let calls = 0;
  // Discover keeps v1's one-step comparison of every option, without planning beyond it.
  const choosing = state.pendingChoices[0]?.kind === 'discover'
    && actions.every((action) => action.type === 'choose');
  for (let depth = 0; depth < (choosing ? 1 : maxDepth); depth++) {
    const next: Node[] = [];
    for (const node of beam) {
      const candidates = (depth === 0 ? actions : legalActions(node.state, catalog, player))
        .slice().sort((a, b) => rank(a) - rank(b));
      for (const action of candidates) {
        if (calls === budget) return resultAction();
        calls++;
        const result = dispatch(node.state, action, catalog);
        if (result.error) throw new Error(`Legal action failed: ${result.error}`);
        const child: Node = { state: result.state, first: node.first ?? action, score: score(result.state) };
        if (!result.state.pendingChoices.length || result.state.winner !== null) {
          if (!best || child.score > best.score) best = child;
          // Compare actual turn outcomes; prefixes only guide expansion and back up limits.
          if (result.state.winner !== null || choosing
            || (result.state.activePlayer !== player && !result.state.turnContinuation)) {
            if (!completed || child.score > completed.score) completed = child;
          }
        } else if (!unfinished || child.score > unfinished.score) unfinished = child;
        if (child.score === Infinity) return child.first!;
        // endTurn may pause on chooseOne before the engine completes the turn.
        const pending = result.state.pendingChoices[0];
        if (result.state.winner === null && result.state.activePlayer === player
          && (action.type !== 'endTurn' || pending?.kind === 'chooseOne')
          && (!pending || pending.player === player)) next.push(child);
      }
    }
    // Stable sort preserves candidate order for equal scores (including infinities).
    beam = next.sort((a, b) => a.score === b.score ? 0 : a.score > b.score ? -1 : 1).slice(0, width);
    if (!beam.length) break;
  }
  return resultAction();
}
