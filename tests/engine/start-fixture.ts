import { createMatchState, dispatch } from '../../src/engine/index';
import type { CardCatalog, DispatchResult } from '../../src/engine/index';
import { catalog } from './catalog';

export function finishMulligans(initial: DispatchResult, definitions: CardCatalog = catalog): DispatchResult {
  let result = initial;
  const events = [...initial.events];
  for (const player of [0, 1] as const) {
    if (result.state.winner !== null) break;
    result = dispatch(result.state, { type: 'mulligan', player, replace: [] }, definitions);
    if (result.error) return result;
    events.push(...result.events);
  }
  return { ...result, events };
}

export function startReady(seed = 42,
  decks: [string[], string[]] = [Array.from({ length: 30 }, (_, i) => `card-${i}`), Array.from({ length: 30 }, (_, i) => `card-${i}`)],
  definitions: CardCatalog = catalog): DispatchResult {
  return finishMulligans(dispatch(createMatchState(), { type: 'startMatch', seed, decks }, definitions), definitions);
}
