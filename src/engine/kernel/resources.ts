import type { EffectApi } from '../../effects/index';
import type { CardPosition, PlayerId } from '../../effects/index';
import type { CardInstance } from '../entities/types';
import { nextRandom } from '../../shared/index';
import { destroyWeapon } from '../deaths';
import { equipWeapon } from '../weapons';
import { drawCards } from '../draw';
import { createCardInstance, createMinion } from '../entities/create';
import { summonMinion } from '../entities/summon';
import { getStat } from '../stats';
import { resolveEntity } from '../entities/resolve';
import { refreshAuras } from '../auras/index';
import type { KernelContext } from './context';
import { quantity } from './context';

export function resourceOperations({ state, catalog, events, deferWinner }: KernelContext): Pick<EffectApi,
  'random' | 'getArmor' | 'gainArmor' | 'loseArmor' | 'draw' | 'gainManaCrystal' | 'discardRandom' | 'equipWeapon' | 'transform'
  | 'summon' | 'summonFromPool' | 'createCard' | 'copyFromDeck' | 'destroyWeapon' | 'counter'> {
  const summon: EffectApi['summon'] = (player, cardId) => {
    summonMinion(state, catalog, events, player, cardId);
  };
  const placeCard = (player: PlayerId, card: CardInstance, zone: 'hand' | 'deck', position?: CardPosition) => {
    const owner = state.players[player];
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
  };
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
      if (state.players[player]) drawCards(state, player, quantity(count), events, !deferWinner);
    },
    gainManaCrystal(player, count, full) {
      // Multi-crystal overflow awaits a design decision; reject unsupported data.
      if (count !== 1 || full !== false) return;
      const owner = state.players[player];
      if (!owner || owner.hero.destroyed) return;
      if (owner.manaCrystals >= getStat(owner.stats.maxMana)) {
        drawCards(state, player, 1, events, !deferWinner);
        return;
      }
      owner.manaCrystals += 1;
      // Empty capacity uses the existing spent-mana offset until the next own turn.
      owner.manaSpent += 1;
      events.push({ type: 'manaGained', player, amount: 1, manaCrystals: owner.manaCrystals });
    },
    discardRandom(player, count) {
      const owner = state.players[player];
      if (!owner) return;
      const total = Math.min(quantity(count), owner.hand.length);
      for (let discarded = 0; discarded < total; discarded++) {
        const index = Math.floor(nextRandom(state.rng) * owner.hand.length);
        const card = owner.hand.splice(index, 1)[0]!;
        owner.graveyard.push(card);
        events.push({ type: 'cardDiscarded', player, card: structuredClone(card) });
      }
    },
    equipWeapon(player, cardId) {
      const card = catalog.get(cardId);
      if (!state.players[player] || card?.type !== 'weapon') return;
      equipWeapon(state, player, card, createCardInstance(state.nextInstanceId++, cardId), events);
    },
    transform(target, cardId) {
      const original = resolveEntity(state, target);
      const card = catalog.get(cardId);
      if (original?.kind !== 'minion' || card?.type !== 'minion') return;
      const { value: old } = original;
      const board = state.players[old.owner].board;
      const minion = createMinion(state.nextInstanceId++, card, old.owner, old.summonedOnTurn);
      minion.attacksThisTurn = old.attacksThisTurn;
      board[board.indexOf(old)] = minion;
      events.push({ type: 'minionTransformed', fromInstanceId: old.instanceId,
        fromCardId: old.cardId, toCardId: cardId,
        target: { kind: 'minion', player: old.owner, instanceId: minion.instanceId, zone: 'board' } });
      refreshAuras(state, catalog, events);
    },
    summon,
    summonFromPool(player, pool, distinct) {
      const owner = state.players[player];
      if (!owner || owner.board.length >= getStat(owner.stats.boardSlots)) return;
      const valid = pool.filter(id => catalog.get(id)?.type === 'minion');
      const missing = distinct ? valid.filter(id => !owner.board.some(minion => minion.cardId === id)) : [];
      const choices = missing.length ? missing : valid;
      if (choices.length) summon(player, choices[Math.floor(nextRandom(state.rng) * choices.length)]!);
    },
    createCard(player, cardId, zone, position) {
      if (!state.players[player]) return;
      placeCard(player, createCardInstance(state.nextInstanceId++, cardId), zone, position);
    },
    copyFromDeck(player, fromPlayer, count) {
      const owner = state.players[player], source = state.players[fromPlayer];
      if (!owner || !source) return;
      const total = Math.min(quantity(count), source.deck.length,
        Math.max(0, getStat(owner.stats.handLimit) - owner.hand.length));
      if (!total) return;
      const pool = [...source.deck];
      for (let copied = 0; copied < total; copied++) {
        const index = Math.floor(nextRandom(state.rng) * pool.length);
        const card = structuredClone(pool.splice(index, 1)[0]!);
        card.instanceId = state.nextInstanceId++;
        for (const stat of Object.values(card.stats)) {
          if (!stat) continue;
          stat.modifiers = stat.modifiers.filter(entry => !entry.aura);
          for (const entry of stat.modifiers) entry.id = `modifier-${state.nextModifierId++}`;
        }
        for (const trigger of card.triggers ?? []) {
          if (trigger.instanceId !== undefined) trigger.instanceId = state.nextInstanceId++;
        }
        placeCard(player, card, 'hand');
      }
    },
    destroyWeapon(player) {
      destroyWeapon(state, player, events);
    },
    counter: (name, player) => state.players[player]?.counters[name] ?? 0,
  };
}
