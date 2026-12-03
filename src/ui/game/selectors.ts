import { getStat, getMinionHealth, hasProperty, type Action, type MatchState, type PlayerId,
  type PlayerState, type MinionState, type CardInstance } from '../../engine/index';
import { catalog } from './catalog';

export function watchingPlayer(state: MatchState): PlayerId {
  return state.pendingChoices[0]?.player ?? state.activePlayer;
}

export function manaCrystals(player: PlayerState) {
  const available = player.manaCrystals + getStat(player.stats.tempMana) - player.manaSpent;
  const total = Math.min(10, Math.max(0, player.manaCrystals, available));
  const locked = Math.min(total, Math.max(0, player.manaLocked ?? 0));
  const lit = Math.min(total - locked, Math.max(0, available - (player.manaLocked ?? 0)));
  return { lit, dim: total - lit - locked, locked };
}

export function canPlay(actions: readonly Action[], instanceId: number): boolean {
  return actions.some(a => a.type === 'playCard' && a.instanceId === instanceId);
}

export function minionFlags(minion: MinionState, actions: readonly Action[]) {
  return {
    taunt: hasProperty(minion, 'taunt'),
    divineShield: hasProperty(minion, 'divineShield'),
    stealth: hasProperty(minion, 'stealth'),
    frozen: minion.statuses.some(s => s.status === 'frozen'),
    canAttack: actions.some(a => a.type === 'attack' && a.attacker.kind === 'minion'
      && a.attacker.instanceId === minion.instanceId && a.player === minion.owner),
    legendary: catalog.get(minion.cardId)?.rarity === 'legendary',
    damaged: minion.damage > 0,
  };
}

export function handCard(card: CardInstance, actions: readonly Action[]) {
  const definition = catalog.get(card.cardId)!;
  return { instanceId: card.instanceId, card: definition,
    cost: card.stats.cost ? getStat(card.stats.cost) : definition.cost,
    playable: canPlay(actions, card.instanceId) };
}

export function boardMinion(minion: MinionState, actions: readonly Action[]) {
  return { instanceId: minion.instanceId, card: catalog.get(minion.cardId)!,
    attack: getStat(minion.stats.attack), health: getMinionHealth(minion),
    ...minionFlags(minion, actions) };
}
