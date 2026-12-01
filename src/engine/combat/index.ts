import type { EntityRef, Keyword } from '../../effects/index';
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
  const api = createEffectApi(state, catalog, events, true);
  const outgoing = attackValue(state, from, attacker.player);
  const incoming = to.kind === 'minion' ? attackValue(state, to, defender.player) : 0;
  const keywords = (ref: EntityRef, entity: typeof from): Keyword[] => entity.kind === 'minion'
    ? [...entity.value.keywords] : [...(catalog.get(state.players[ref.player].weapon?.cardId ?? '')?.keywords ?? [])];
  const fromKeywords = keywords(attacker, from), toKeywords = keywords(defender, to);
  events.push({ type: 'attackDeclared', attacker: structuredClone(attacker), defender: structuredClone(defender) });
  from.value.statuses = from.value.statuses.filter((entry) => entry.status !== 'stealth');
  // Both amounts and keyword sets are captured before either hit. Deaths wait until dispatch aftermath.
  const hit = (source: EntityRef, target: EntityRef, amount: number): number => {
    const start = events.length;
    api.damage(source, target, amount);
    return events.slice(start).reduce((total, event) => total
      + (event.type === 'minionDamaged' || event.type === 'heroDamaged' ? event.amount : 0), 0);
  };
  const dealt = hit(attacker, defender, outgoing);
  const returned = hit(defender, attacker, incoming);
  const applyKeywords = (source: EntityRef, target: typeof from, list: Keyword[], amount: number): void => {
    if (!amount) return;
    if (list.includes('poisonous') && target.kind === 'minion') target.value.destroyed = true;
    if (list.includes('lifesteal')) api.heal({ kind: 'hero', player: source.player }, amount);
  };
  applyKeywords(attacker, to, fromKeywords, dealt);
  applyKeywords(defender, from, toKeywords, returned);
  if (from.kind === 'hero') {
    const weapon = state.players[attacker.player].weapon;
    if (weapon) api.addModifier({ kind: 'weapon', player: attacker.player, instanceId: weapon.instanceId },
      'durability', 'add', -1, 'permanent', attacker);
  }
  from.value.attacksThisTurn += 1;
  events.push({ type: 'attackCompleted', attacker: structuredClone(attacker), defender: structuredClone(defender) });
}
