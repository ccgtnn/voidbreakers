import { getStat, getHeroHealth, type Action, type MatchState,
  type PlayerState, type PlayerId } from '../../engine/index';
import type { HeroDef } from '../../content/index';
import { catalog } from './catalog';
import { boardMinion, handCard, manaCrystals, watchingPlayer } from './selectors';

export function battleSides(state: MatchState, actions: readonly Action[], heroes: readonly HeroDef[],
  viewer: PlayerId = watchingPlayer(state)) {
  return (['enemy', 'player'] as const).map(side => {
    const id = side === 'player' ? viewer : (1 - viewer) as 0 | 1;
    const player = state.players[id];
    return { side, id, player, hero: heroes[id]!,
      hand: side === 'player' ? player.hand.map(c => handCard(c, actions)) : [],
      board: player.board.map(m => boardMinion(m, actions)), mana: manaCrystals(player) };
  });
}

export function heroDetails(player: PlayerState) {
  const cost = getStat(player.stats.heroPowerCost);
  const weapon = player.weapon;
  return {
    health: getHeroHealth(player.hero), armor: player.hero.armor,
    attack: getStat(player.hero.stats.attack) + (weapon ? getStat(weapon.stats.attack) : 0),
    power: catalog.get(player.heroPower?.cardId ?? ''), cost,
    powerDim: Boolean(player.heroPower?.usedThisTurn) || manaCrystals(player).lit < cost,
    weapon: weapon ? { cardId: weapon.cardId, attack: getStat(weapon.stats.attack),
      durability: getStat(weapon.stats.durability),
      baseAttack: catalog.get(weapon.cardId)?.attack ?? 0,
      baseDurability: catalog.get(weapon.cardId)?.durability ?? 0 } : null,
  };
}

export function canEndTurn(actions: readonly Action[]): boolean {
  return actions.some(a => a.type === 'endTurn');
}
