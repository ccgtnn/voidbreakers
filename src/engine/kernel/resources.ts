import type { EffectApi } from '../../effects/index';
import { nextRandom } from '../../shared/index';
import { drawCards } from '../draw';
import { createCardInstance, createMinion } from '../entities/create';
import { getStat } from '../stats';
import type { KernelContext } from './context';
import { quantity } from './context';

export function resourceOperations({ state, catalog, events }: KernelContext): Pick<EffectApi,
  'random' | 'getArmor' | 'gainArmor' | 'loseArmor' | 'draw' | 'summon' | 'createCard' | 'destroyWeapon' | 'counter'> {
  return {
    random: () => nextRandom(state.rng),
    getArmor: (player) => state.players[player]?.hero.armor ?? 0,
    gainArmor(player, amount) {
      const owner = state.players[player];
      if (!owner || owner.hero.destroyed) return;
      amount = quantity(amount);
      owner.hero.armor += amount;
      if (amount) events.push({ type: 'armorGained', player, amount });
    },
    loseArmor(player, amount) {
      const owner = state.players[player];
      if (!owner || owner.hero.destroyed) return;
      amount = Math.min(owner.hero.armor, quantity(amount));
      owner.hero.armor -= amount;
      if (amount) events.push({ type: 'armorLost', player, amount });
    },
    draw(player, count) {
      if (state.players[player]) drawCards(state, player, quantity(count), events);
    },
    summon(player, cardId) {
      const owner = state.players[player];
      const card = catalog.get(cardId);
      if (!owner || !card || card.type !== 'minion' || owner.board.length >= getStat(owner.stats.boardSlots)) return;
      const minion = createMinion(state.nextInstanceId++, card, player, state.turn);
      owner.board.push(minion);
      events.push({ type: 'minionSummoned', player,
        target: { kind: 'minion', player, instanceId: minion.instanceId, zone: 'board' }, cardId });
    },
    createCard(player, cardId, zone, position) {
      const owner = state.players[player];
      if (!owner) return;
      const card = createCardInstance(state.nextInstanceId++, cardId);
      if (zone === 'hand' && owner.hand.length >= getStat(owner.stats.handLimit)) {
        owner.graveyard.push(card);
        events.push({ type: 'cardBurned', player, card: structuredClone(card) });
        return;
      }
      const cards = owner[zone];
      const index = position === 'top' ? 0 : position === 'random'
        ? Math.floor(nextRandom(state.rng) * (cards.length + 1)) : cards.length;
      cards.splice(index, 0, card);
      events.push({ type: 'cardCreated', player, zone, card: structuredClone(card) });
    },
    destroyWeapon(player) {
      const owner = state.players[player];
      if (!owner?.weapon) return;
      const { instanceId, cardId } = owner.weapon;
      owner.weapon = null;
      events.push({ type: 'weaponDestroyed', player, instanceId, cardId });
    },
    counter: (name, player) => state.players[player]?.counters[name] ?? 0,
  };
}
