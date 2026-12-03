import { runEffects } from '../../effects/index';
import type { EffectApi, EffectContext } from '../../effects/index';
import { nextRandom, shuffle } from '../../shared/index';
import type { KernelContext } from '../kernel/context';
import { createEffectApi } from '../kernel/index';
import type { MatchState, PlayerId } from '../state';
import type { CardCatalog } from '../entities/types';
import type { MatchEvent } from '../events';
import { chooseError } from './validate';
import type { TriggerProcessor } from '../triggers/index';
import type { PendingChoice } from './types';

type DiscoverChoice = Extract<PendingChoice, { kind: 'discover' }>;

export function discoverOperation({ state, catalog, events }: KernelContext): NonNullable<EffectApi['discover']> {
  return (player, pool, then, context, continuation) => {
    const candidates = [...catalog].filter(([, card]) => !card.token
      && (!pool.class || card.class === pool.class) && (!pool.cardType || card.type === pool.cardType))
      .map(([id]) => id).sort();
    if (!candidates.length) return continuation ? runEffects([], context, continuation) : undefined;
    const options = shuffle(candidates, state.rng).slice(0, 3);
    const choice: DiscoverChoice = { kind: 'discover', player, options, then: structuredClone(then),
      source: structuredClone(context.source), sourceType: context.sourceType, ...(continuation ? { continuation: structuredClone(continuation) } : {}) };
    events.push({ type: 'discoverOffered', player, options: [...options] });
    if (player === state.activePlayer) { state.pendingChoices.push(choice); return !!continuation; }
    return resolveDiscover(state, choice, Math.floor(nextRandom(state.rng) * options.length), catalog, events, true, context.resolveDamageDeath);
  };
}

export function choose(state: MatchState, player: PlayerId, index: number, catalog: CardCatalog,
  events: MatchEvent[], triggers?: TriggerProcessor): string | undefined {
  const error = chooseError(state, player, index, catalog);
  if (error) return error;
  const choice = state.pendingChoices[0]!;
  if (choice.kind !== 'discover') return;
  state.pendingChoices.shift();
  resolveDiscover(state, choice, index, catalog, events, false, triggers?.resolveDamageDeath);
}

function resolveDiscover(state: MatchState, choice: DiscoverChoice, index: number, catalog: CardCatalog,
  events: MatchEvent[], auto = false, resolveDamageDeath?: EffectContext['resolveDamageDeath']): boolean {
  const { player } = choice;
  const cardId = choice.options[index]!;
  const instanceId = state.nextInstanceId;
  const api = createEffectApi(state, catalog, events, true,
    choice.sourceType === 'heroPower' ? { sourceType: 'heroPower' } : {});
  api.createCard(player, cardId, 'hand');
  events.push({ type: 'discoverChosen', player, index, cardId, ...(auto ? { auto: true } : {}) });
  return runEffects(choice.then, { api, player, source: choice.source, sourceType: choice.sourceType,
    eventTarget: { kind: 'card', player, instanceId, zone: 'hand' },
    ...(resolveDamageDeath ? { resolveDamageDeath } : {}) }, choice.continuation);
}
