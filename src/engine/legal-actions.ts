import { effectChoiceActions } from './choices/effect-choice';
import { validate } from './play/validate';
import type { Action } from './dispatch';
import type { MatchState, PlayerId } from './state';
import type { CardCatalog } from './entities/types';
import { references } from './kernel/query';
import { actionError } from './validate';
import { actionTargets } from './targets';
import { preparePlay } from './play/index';
import { powerContext } from './hero-power';

/** Enumerate shapes, then use dispatch's checks; never execute or clone per candidate. */
export function legalActions(state: MatchState, catalog: CardCatalog, player: PlayerId): Action[] {
  if (state.winner !== null || (player !== 0 && player !== 1)) return [];
  const first = state.pendingChoices[0];
  if (first) {
    if (first.kind === 'chooseOne') return effectChoiceActions(state, first, catalog, player)
      .filter(action => !actionError(state, action, catalog));
    const candidates: Action[] = first.kind === 'mulligan'
      ? [{ type: 'mulligan', player, replace: [] }]
      : first.options.map((_, index) => ({ type: 'choose', player, index }));
    return candidates.filter((action) => !actionError(state, action, catalog));
  }
  if (actionError(state, { type: 'endTurn', player }, catalog)) return [];
  const refs = references(state, 'board');
  const actions: Action[] = [];
  const add = (action: Action) => { if (!actionError(state, action, catalog)) actions.push(action); };
  for (const card of state.players[player].hand) {
    const context = preparePlay(state, { type: 'playCard', player, instanceId: card.instanceId }, catalog);
    if (typeof context === 'string') continue;
    const targets = [undefined, ...actionTargets(state, context.definition, context.effect)];
    const positions = catalog.get(card.cardId)?.type === 'minion'
      ? Array.from({ length: state.players[player].board.length + 1 }, (_, i) => i) : [undefined];
    for (const target of targets) for (const position of positions) {
      const action = { type: 'playCard' as const, player, instanceId: card.instanceId,
        ...(target ? { target: { ...target } } : {}), ...(position !== undefined ? { position } : {}) };
      context.action = action;
      if (target) context.effect.chosenTarget = action.target!;
      else delete context.effect.chosenTarget;
      if (!validate(context)) actions.push(action);
    }
  }
  const characters = refs.filter((ref) => ref.kind === 'hero' || ref.kind === 'minion');
  for (const attacker of characters.filter(ref => ref.player === player))
    for (const defender of characters.filter(ref => ref.player !== player)) {
    add({ type: 'attack', player, attacker: { ...attacker }, defender: { ...defender } });
  }
  const power = state.players[player].heroPower;
  const definition = power && catalog.get(power.cardId);
  if (definition) {
    const context = powerContext(state, { type: 'heroPower', player }, catalog);
    for (const target of [undefined, ...actionTargets(state, definition, context)]) {
      add({ type: 'heroPower', player, ...(target ? { target: { ...target } } : {}) });
    }
  }
  add({ type: 'endTurn', player });
  return actions;
}
