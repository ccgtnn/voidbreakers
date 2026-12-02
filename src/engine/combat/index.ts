import type { EntityRef } from '../../effects/index';
import type { MatchState } from '../state';
import type { CardCatalog } from '../entities/types';
import type { MatchEvent } from '../events';
import { resolveEntity } from '../entities/resolve';
import { createEffectApi } from '../kernel/index';
import { attackValue, validateAttack } from './validate';
import type { AttackAction } from './validate';

export function attack(state: MatchState, action: AttackAction, catalog: CardCatalog,
  events: MatchEvent[]): string | undefined {
  const error = validateAttack(state, action);
  if (error) return error;
  const { attacker, defender } = action;
  const from = resolveEntity(state, attacker)!, to = resolveEntity(state, defender)!;
  if ((from.kind !== 'hero' && from.kind !== 'minion') || (to.kind !== 'hero' && to.kind !== 'minion')) return;
  const healing: { target: EntityRef; amount: number }[] = [];
  const api = createEffectApi(state, catalog, events, true, {
    lifesteal: (target, amount) => healing.push({ target, amount }),
  });
  const outgoing = attackValue(state, from, attacker.player);
  const incoming = to.kind === 'minion' ? attackValue(state, to, defender.player) : 0;
  events.push({ type: 'attackDeclared', attacker: structuredClone(attacker), defender: structuredClone(defender) });
  from.value.statuses = from.value.statuses.filter((entry) => entry.status !== 'stealth');
  if (from.kind === 'minion') from.value.keywords = from.value.keywords.filter((entry) => entry !== 'stealth');
  // Capture both attack amounts before either hit; dead defenders still retaliate.
  api.damage(attacker, defender, outgoing);
  api.damage(defender, attacker, incoming);
  for (const { target, amount } of healing) api.heal(target, amount);
  if (from.kind === 'hero') {
    const weapon = state.players[attacker.player].weapon;
    if (weapon) api.addModifier({ kind: 'weapon', player: attacker.player, instanceId: weapon.instanceId },
      'durability', 'add', -1, 'permanent', attacker);
  }
  from.value.attacksThisTurn += 1;
  events.push({ type: 'attackCompleted', attacker: structuredClone(attacker), defender: structuredClone(defender) });
}
