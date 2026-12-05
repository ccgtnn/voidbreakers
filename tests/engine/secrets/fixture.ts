import { expect } from 'vitest';
import type { Ability, Effect, EntityRef, PlayerId } from '../../../src/effects/index';
import { createCardInstance, createEffectApi, createMatchState, dispatch, legalActions,
  type MatchState } from '../../../src/engine/index';
import { definition } from '../catalog';

export const mine: Ability = { trigger: { on: 'beforeAttack', who: 'enemy', targetKind: 'hero' },
  effects: [{ type: 'damage', target: { type: 'all', filter: { kind: 'character', side: 'enemy' } }, amount: 2 }] };
export const hero = (player: PlayerId): EntityRef => ({ kind: 'hero', player });
export function fixture() {
  const state = createMatchState(); state.turn = 3;
  for (const owner of state.players) owner.manaCrystals = 10;
  const catalog = new Map([
    definition('mine', { type: 'spell', cost: 2, secret: mine }),
    definition('unit', { attack: 3, health: 5 }),
    definition('small', { attack: 2, health: 2 }),
    definition('bonus', { keywords: [{ type: 'spellDamage', amount: 1 }] }),
    definition('double', { auras: [{ scope: { kind: 'player', side: 'friendly' },
      stat: 'spellAndHeroPowerMultiplier', op: 'multiply', value: 2 }] }),
    definition('bow', { type: 'weapon', attack: 3, durability: 2, abilities: [
      { trigger: { on: 'secretRevealed', who: 'friendly' }, effects: [
        { type: 'modifyStat', target: 'source', stat: 'durability', op: 'add', value: 1, duration: 'permanent' },
      ] },
    ] }),
  ].map(card => [card.id, card]));
  const summon = (id: string, player: PlayerId = 1) => {
    createEffectApi(state, catalog, []).summon(player, id);
    const unit = state.players[player].board.at(-1)!; unit.summonedOnTurn = 1;
    return { kind: 'minion' as const, player, instanceId: unit.instanceId, zone: 'board' as const };
  };
  const put = (id: string, player: PlayerId = 0) => {
    const card = createCardInstance(state.nextInstanceId++, id); state.players[player].hand.push(card); return card.instanceId;
  };
  const play = (current: MatchState, id: string, player: PlayerId = 0) => {
    const card = createCardInstance(current.nextInstanceId++, id); current.players[player].hand.push(card);
    const result = dispatch(current, { type: 'playCard', player, instanceId: card.instanceId }, catalog);
    expect(result.error).toBeUndefined(); return result;
  };
  const attack = (current: MatchState, attacker: EntityRef) => {
    current.activePlayer = attacker.player;
    const action = { type: 'attack' as const, player: attacker.player, attacker, defender: hero(attacker.player === 0 ? 1 : 0) };
    expect(legalActions(current, catalog, attacker.player)).toContainEqual(action);
    const before = structuredClone(current), result = dispatch(current, action, catalog);
    expect(result.error).toBeUndefined(); expect(current).toEqual(before);
    expect(dispatch(current, action, catalog)).toEqual(result);
    return result;
  };
  const spell = (id: string, effects: Effect[]) => catalog.set(id, definition(id, { type: 'spell', cost: 0,
    abilities: [{ trigger: { on: 'spell' }, effects }] }));
  return { state, catalog, summon, put, play, attack, spell };
}
