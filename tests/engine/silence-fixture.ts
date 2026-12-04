import { expect } from 'vitest';
import type { Effect, EntityRef, StatName, StatOp } from '../../src/effects/index';
import { createCardInstance, dispatch } from '../../src/engine/index';
import type { CardCatalog, MatchState } from '../../src/engine/index';
import { definition } from './catalog';
import { healingFixture } from './triggers/healed-fixture';

export const selected = { type: 'chosen', filter: { kind: 'minion' } } as const;
export const silence: Effect = { type: 'addStatus', target: selected, status: 'silenced', duration: 'permanent' };
export const modifier = (stat: StatName, op: StatOp, value: number): Effect =>
  ({ type: 'modifyStat', target: selected, stat, op, value, duration: 'permanent' });
export const damage = (amount: number): Effect => ({ type: 'damage', target: selected, amount });
export const growth: Effect = { type: 'modifyStat', target: selected, stat: 'health', op: 'add',
  value: { type: 'targetStat', stat: 'health' }, duration: 'permanent' };

export function fixture() {
  const f = healingFixture();
  const unit = f.summon('unit');
  return { ...f, unit };
}

export function cast(state: MatchState, catalog: CardCatalog, effects: Effect[], target: EntityRef) {
  const input = structuredClone(state), cards = new Map(catalog);
  cards.set('silence-fixture-spell', definition('silence-fixture-spell', { type: 'spell', cost: 0,
    abilities: [{ trigger: { on: 'spell' }, effects }] }));
  const instanceId = input.nextInstanceId++;
  input.players[0].hand.push(createCardInstance(instanceId, 'silence-fixture-spell'));
  const action = { type: 'playCard' as const, player: 0 as const, instanceId, target };
  const before = structuredClone(input);
  const result = dispatch(input, action, cards);
  expect(result.error).toBeUndefined(); expect(input).toEqual(before);
  expect(dispatch(input, action, cards)).toEqual(result);
  return result;
}
