import type { ChooseOption, Effect } from '../../src/effects/index';
import * as engine from '../../src/engine/index';
import { catalog, ready } from './fixture';

export const armor = (amount: number): Effect => ({ type: 'gainArmor', amount });
export const burn = (amount: number): Effect => ({ type: 'damage', target: 'enemyHero', amount });
export const choice = (options: ChooseOption[]): Effect => ({ type: 'chooseOne', options });
export const branch = (effects: Effect[]): ChooseOption => ({ label: 'option', effects });
export const chosen = { type: 'chosen', filter: { kind: 'character' } } as const;
export const buff: Effect = {
  type: 'modifyStat', target: chosen, stat: 'attack', op: 'add', value: 2, duration: 'permanent',
};
export function fixture(effect: Effect) {
  const cards = new Map(catalog);
  cards.set('test-choice', { id: 'test-choice', name: 'Choice', type: 'spell', cost: 0,
    class: 'neutral', rarity: 'common', keywords: [], auras: [], tags: [], abilities: [{ trigger: { on: 'spell' }, effects: [effect] }] });
  const state = ready();
  state.players[0].hand.push(engine.createCardInstance(state.nextInstanceId++, 'test-choice'));
  function apply(input: engine.MatchState, action: engine.Action) {
    const result = engine.dispatch(input, action, cards);
    if (result.error) throw new Error(result.error);
    return result.state;
  }
  function open() {
    return apply(state, { type: 'playCard', player: 0, instanceId: state.players[0].hand[0]!.instanceId });
  }
  return { state, cards, apply, open };
}
