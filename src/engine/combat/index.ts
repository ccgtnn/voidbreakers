import type { TriggerProcessor } from '../triggers/index';
import { removeProperty } from '../entities/statuses';
import type { EntityRef, HealingOrigin } from '../../effects/index';
import type { MatchState } from '../state';
import type { CardCatalog } from '../entities/types';
import type { MatchEvent } from '../events';
import { resolveEntity } from '../entities/resolve';
import { createEffectApi } from '../kernel/index';
import { attackValue, validateAttack } from './validate';
import type { AttackAction } from './validate';

export function attack(state: MatchState, action: AttackAction, catalog: CardCatalog,
  events: MatchEvent[], triggers: TriggerProcessor): string | undefined {
  const error = validateAttack(state, action);
  if (error) return error;
  const { attacker, defender } = action;
  const from = resolveEntity(state, attacker)!, to = resolveEntity(state, defender)!;
  if ((from.kind !== 'hero' && from.kind !== 'minion') || (to.kind !== 'hero' && to.kind !== 'minion')) return;
  const healing: { target: EntityRef; amount: number; origin: HealingOrigin }[] = [];
  const api = createEffectApi(state, catalog, events, true, {
    lifesteal: (target, amount, origin) => healing.push({ target, amount, origin: structuredClone(origin) }),
  });
  events.push({ type: 'attackDeclared', attacker: structuredClone(attacker), defender: structuredClone(defender) });
  removeProperty(from.value, attacker, 'stealth', 'consumed', events);
  from.value.attacksThisTurn += 1;
  triggers.settle();
  const currentFrom = resolveEntity(state, attacker), currentTo = resolveEntity(state, defender);
  if (!currentFrom || !currentTo || state.winner !== null
      || (currentFrom.kind !== 'hero' && currentFrom.kind !== 'minion')
      || (currentTo.kind !== 'hero' && currentTo.kind !== 'minion')) return;
  const outgoing = attackValue(state, currentFrom, attacker.player);
  const incoming = currentTo.kind === 'minion' ? attackValue(state, currentTo, defender.player) : 0;
  // Capture both attack amounts before either hit; dead defenders still retaliate.
  api.damage(attacker, defender, outgoing);
  api.damage(defender, attacker, incoming);
  for (const { target, amount, origin } of healing) api.heal(target, amount, origin);
  if (from.kind === 'hero') {
    const weapon = state.players[attacker.player].weapon;
    if (weapon) api.addModifier({ kind: 'weapon', player: attacker.player, instanceId: weapon.instanceId },
      'durability', 'add', -1, 'permanent', attacker);
  }
  events.push({ type: 'attackCompleted', attacker: structuredClone(attacker), defender: structuredClone(defender) });
}
