import { runEffects } from '../../effects/index';
import type { EffectApi } from '../../effects/index';
import { shuffle } from '../../shared/index';
import type { KernelContext } from '../kernel/context';
import { createEffectApi } from '../kernel/index';
import type { MatchState, PlayerId } from '../state';
import type { CardCatalog } from '../entities/types';
import type { MatchEvent } from '../events';
import { chooseError } from './validate';

export function discoverOperation({ state, catalog, events }: KernelContext): NonNullable<EffectApi['discover']> {
  return (player, pool, then, context) => {
    const candidates = [...catalog].filter(([, card]) => !card.token
      && (!pool.class || card.class === pool.class) && (!pool.cardType || card.type === pool.cardType))
      .map(([id]) => id).sort();
    if (!candidates.length) return;
    const options = shuffle(candidates, state.rng).slice(0, 3);
    state.pendingChoices.push({ kind: 'discover', player, options, then: structuredClone(then),
      source: structuredClone(context.source), sourceType: context.sourceType });
    events.push({ type: 'discoverOffered', player, options: [...options] });
  };
}

export function choose(state: MatchState, player: PlayerId, index: number, catalog: CardCatalog,
  events: MatchEvent[]): string | undefined {
  const error = chooseError(state, player, index);
  if (error) return error;
  const choice = state.pendingChoices[0]!;
  if (choice.kind !== 'discover') return;
  state.pendingChoices.shift();
  const cardId = choice.options[index]!;
  const instanceId = state.nextInstanceId;
  const api = createEffectApi(state, catalog, events, true,
    choice.sourceType === 'heroPower' ? { sourceType: 'heroPower' } : {});
  api.createCard(player, cardId, 'hand');
  events.push({ type: 'discoverChosen', player, index, cardId });
  runEffects(choice.then, { api, player, source: choice.source, sourceType: choice.sourceType,
    eventTarget: { kind: 'card', player, instanceId, zone: 'hand' } });
}
