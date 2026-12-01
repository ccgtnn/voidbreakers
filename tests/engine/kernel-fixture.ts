import type { EffectContext, EntityRef } from '../../src/effects/index';
import { createEffectApi, createMatchState } from '../../src/engine/index';
import type { CardCatalog, MatchEvent } from '../../src/engine/index';
import { definition } from './catalog';

export const kernelCatalog: CardCatalog = new Map([
  definition('unit'), definition('shield', { keywords: ['divineShield', 'taunt'], class: 'warrior' }),
  definition('mage', { keywords: ['spellDamage', { type: 'spellDamage', amount: 2 }], class: 'mage' }),
  definition('blade', { type: 'weapon', attack: 4, durability: 3 }),
  definition('frost', { type: 'spell', class: 'mage', abilities: [{ trigger: { on: 'spell' }, effects: [
    { type: 'damage', target: { type: 'chosen', filter: { kind: 'character' } }, amount: 3 },
    { type: 'addStatus', target: { type: 'chosen', filter: { kind: 'character' } }, status: 'frozen', duration: 'permanent' },
  ] }] }),
  definition('wave', { type: 'spell', abilities: [{ trigger: { on: 'spell' }, effects: [
    { type: 'damage', target: { type: 'all', filter: { side: 'enemy', kind: 'minion', not: { status: 'frozen' } } }, amount: 1 },
    { type: 'damage', target: { type: 'all', filter: { side: 'enemy', kind: 'minion', status: 'frozen' } }, amount: 2 },
  ] }] }),
].map((card) => [card.id, card]));

export const hero: EntityRef = { kind: 'hero', player: 0 };
export const player: EntityRef = { kind: 'player', player: 0 };
export function setup() {
  const state = createMatchState();
  state.turn = 1;
  const events: MatchEvent[] = [];
  const api = createEffectApi(state, kernelCatalog, events);
  const context: EffectContext = { api, player: 0, source: hero, sourceType: 'spell' };
  const summon = (owner: 0 | 1, cardId = 'unit'): EntityRef => {
    api.summon(owner, cardId);
    const minion = state.players[owner].board.at(-1)!;
    return { kind: 'minion', player: owner, instanceId: minion.instanceId, zone: 'board' };
  };
  return { state, events, api, context, summon };
}
