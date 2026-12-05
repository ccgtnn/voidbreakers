import { createCardInstance, getStat, legalActions } from '../engine/index';
import type { Action, CardCatalog, MatchState, PlayerId } from '../engine/index';
import { createRng, shuffle } from '../shared/index';
import { planTurn } from './planner';
import type { PlannerOptions } from './planner';
import { DEFAULT_WEIGHTS } from './weights';
import type { Weights } from './weights';

export { DEFAULT_WEIGHTS } from './weights';
export type { Weights } from './weights';

export function chooseAction(state: MatchState, catalog: CardCatalog, player: PlayerId,
  options: PlannerOptions & { seed?: number; weights?: Partial<Weights> } = {}): Action {
  const copy = structuredClone(state);
  copy.rng = createRng(options.seed ?? 1);
  const opponent = player === 0 ? 1 : 0;
  // Unknown secrets occupy public slots but have no definition, stats or reactions.
  const secrets = copy.players[opponent].secrets;
  if (secrets?.length) copy.players[opponent].secrets = secrets.map(card =>
    createCardInstance(card.instanceId, ''));
  for (const owner of [player, opponent] as const) {
    const deck = copy.players[owner].deck;
    deck.sort((a, b) => a.instanceId - b.instanceId);
    copy.players[owner].deck = shuffle(deck, copy.rng);
  }
  const actions = legalActions(copy, catalog, player);
  if (!actions.length) throw new Error('chooseAction requires at least one legal action');
  const mulligan = actions.find((action) => action.type === 'mulligan');
  if (mulligan) return { ...mulligan, replace: copy.players[player].hand
    .filter((card) => (card.stats.cost ? getStat(card.stats.cost) : catalog.get(card.cardId)?.cost ?? 0) > 3)
    .map((card) => card.instanceId) };

  return planTurn(copy, catalog, player, { ...DEFAULT_WEIGHTS, ...options.weights }, actions, options);
}
