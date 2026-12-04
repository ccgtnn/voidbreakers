import { expect } from 'vitest';
import type { Effect, EntityRef, Trigger } from '../../../src/effects/index';
import { createEffectApi, dispatch } from '../../../src/engine/index';
import { definition } from '../catalog';
import { catalog as baseCatalog, fixture } from './fixture';

export const healed: Trigger = { on: 'healed', who: 'any', targetKind: 'minion' };
export const draw: Effect[] = [{ type: 'draw', count: 1 }];
export const chosenHeal = (amount = 1): Effect => ({ type: 'heal', amount,
  target: { type: 'chosen', filter: { kind: 'character' } } });
export const wave: Effect = { type: 'heal', amount: 2, target: { type: 'all', filter: { kind: 'minion' } } };

export function healingFixture(trigger: Trigger = healed, effects: Effect[] = draw) {
  const f = fixture();
  const catalog = new Map(baseCatalog);
  catalog.set('heal-watch', definition('heal-watch', { cost: 0, attack: 1, health: 6,
    abilities: [{ trigger, effects }] }));
  const api = createEffectApi(f.state, catalog, []);
  const summon = (id = 'heal-watch', player: 0 | 1 = 0) => {
    api.summon(player, id);
    const minion = f.state.players[player].board.at(-1)!;
    minion.summonedOnTurn = 0;
    return { kind: 'minion' as const, player, instanceId: minion.instanceId };
  };
  const damage = (target: EntityRef, amount: number) => {
    if (target.kind === 'hero') f.state.players[target.player].hero.damage = amount;
    else f.state.players[target.player].board.find(m => m.instanceId === target.instanceId)!.damage = amount;
  };
  const prepare = (effects: Effect[] = [chosenHeal()]) => {
    catalog.set('heal-action', definition('heal-action', { type: 'spell', cost: 0,
      abilities: [{ trigger: { on: 'spell' }, effects }] }));
    return { type: 'playCard' as const, player: 0 as const, instanceId: f.put('heal-action') };
  };
  const play = (effects: Effect[] = [chosenHeal()], target?: EntityRef) => {
    const action = { ...prepare(effects), ...(target ? { target } : {}) };
    const before = structuredClone(f.state);
    const result = dispatch(f.state, action, catalog);
    expect(result.error).toBeUndefined();
    expect(f.state).toEqual(before);
    expect(dispatch(f.state, action, catalog)).toEqual(result);
    return result;
  };
  const stock = (count = 12) => { for (let i = 0; i < count; i++) f.put('unit', 'deck'); };
  return { state: f.state, put: f.put, api, catalog, summon, damage, prepare, play, stock };
}
