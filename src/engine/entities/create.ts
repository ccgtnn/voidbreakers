import type { CardDef, PlayerId } from '../../effects/index';
import { createStat, getStat } from '../stats';
import type { CardInstance, MinionState } from './types';

export function createCardInstance(instanceId: number, cardId: string): CardInstance {
  return { instanceId, cardId, stats: {} };
}

export function createMinion(instanceId: number, card: CardDef, owner: PlayerId, turn: number): MinionState {
  return {
    instanceId, cardId: card.id, owner,
    stats: { attack: createStat(card.attack ?? 0), health: createStat(card.health ?? 0), cost: createStat(card.cost) },
    damage: 0, keywords: structuredClone(card.keywords), statuses: [],
    summonedOnTurn: turn, attacksThisTurn: 0, triggers: [],
  };
}

export function getMinionHealth(minion: MinionState): number {
  return getStat(minion.stats.health) - minion.damage;
}
