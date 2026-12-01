import { BALANCE, createRng } from '../shared/index';
import type { RngState } from '../shared/index';
import { getStat } from './stats';
import type { Stat } from './stats';

export type PlayerId = 0 | 1;
export type Winner = PlayerId | 'draw' | null;
export interface CardInstance { instanceId: number; cardId: string }
export interface HeroState { maxHealth: Stat; damage: number; armor: number }
export interface PlayerStats {
  maxMana: Stat;
  manaPerTurn: Stat;
  handLimit: Stat;
  boardSlots: Stat;
  drawsPerTurn: Stat;
}
export interface PlayerState {
  hero: HeroState;
  manaCrystals: number;
  manaSpent: number;
  stats: PlayerStats;
  deck: CardInstance[];
  hand: CardInstance[];
  board: CardInstance[];
  graveyard: CardInstance[];
  fatigue: number;
}
export interface MatchState {
  players: [PlayerState, PlayerState];
  activePlayer: PlayerId;
  turn: number;
  rng: RngState;
  nextInstanceId: number;
  winner: Winner;
}

const stat = (base: number): Stat => ({ base, modifiers: [] });
function createPlayer(): PlayerState {
  return {
    hero: { maxHealth: stat(BALANCE.heroHealth), damage: 0, armor: 0 },
    manaCrystals: 0, manaSpent: 0,
    stats: {
      maxMana: stat(BALANCE.mana.maximum),
      manaPerTurn: stat(BALANCE.mana.initial),
      handLimit: stat(BALANCE.handLimit),
      boardSlots: stat(BALANCE.boardSlots),
      drawsPerTurn: stat(BALANCE.mana.initial),
    },
    deck: [], hand: [], board: [], graveyard: [], fatigue: 0,
  };
}

/** Unstarted state. dispatch(startMatch) initializes decks and the first turn. */
export function createMatchState(): MatchState {
  return {
    players: [createPlayer(), createPlayer()], activePlayer: 0, turn: 0,
    rng: createRng(0), nextInstanceId: 1, winner: null,
  };
}

export function getHeroHealth(hero: HeroState): number {
  return getStat(hero.maxHealth) - hero.damage;
}
