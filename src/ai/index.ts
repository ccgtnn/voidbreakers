import { dispatch, getStat, legalActions } from '../engine/index';
import type { Action, CardCatalog, MatchState, PlayerId } from '../engine/index';
import { createRng, shuffle } from '../shared/index';
import { evaluate } from './evaluate';
import { DEFAULT_WEIGHTS } from './weights';
import type { Weights } from './weights';

export { DEFAULT_WEIGHTS } from './weights';
export type { Weights } from './weights';

export function chooseAction(state: MatchState, catalog: CardCatalog, player: PlayerId,
  options: { seed?: number; weights?: Partial<Weights> } = {}): Action {
  const copy = structuredClone(state);
  copy.rng = createRng(options.seed ?? 1);
  copy.players[player].deck = shuffle(copy.players[player].deck, copy.rng);
  const opponent = player === 0 ? 1 : 0;
  copy.players[opponent].deck = shuffle(copy.players[opponent].deck, copy.rng);
  const actions = legalActions(copy, catalog, player);
  if (!actions.length) throw new Error('chooseAction requires at least one legal action');
  const mulligan = actions.find((action) => action.type === 'mulligan');
  if (mulligan) return { ...mulligan, replace: copy.players[player].hand
    .filter((card) => (card.stats.cost ? getStat(card.stats.cost) : catalog.get(card.cardId)?.cost ?? 0) > 3)
    .map((card) => card.instanceId) };

  const weights = { ...DEFAULT_WEIGHTS, ...options.weights };
  const baseline = evaluate(copy, catalog, player, weights);
  let best: Action | undefined = actions.find((action) => action.type === 'endTurn');
  let bestScore = best ? baseline : -Infinity;
  let calls = 0;
  const rank = (action: Action) => action.type === 'attack' || action.type === 'heroPower'
    ? 0 : action.type === 'playCard' ? 1 : 2;
  const ordered = actions.slice().sort((a, b) => rank(a) - rank(b));
  for (const action of ordered) {
    if (action.type === 'endTurn') continue;
    if (calls >= 500) break;
    calls++;
    const result = dispatch(structuredClone(copy), action, catalog);
    if (result.error) throw new Error(`Legal action failed: ${result.error}`);
    const score = evaluate(result.state, catalog, player, weights);
    if (!best || score > bestScore) {
      best = action;
      bestScore = score;
    }
  }
  return best!;
}
