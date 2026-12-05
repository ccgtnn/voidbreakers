import type { TurnContinuation } from './turn';
import type { PendingChoice } from './choices/types';
import { BALANCE, createRng } from '../shared/index';
import type { RngState } from '../shared/index';
import { getStat } from './stats';
import type { Stat } from './stats';
import type { EntityStats, CardInstance, MinionState, WeaponState, RegisteredTrigger, StoredStatus, AuraStatus } from './entities/types';
export type { CardInstance } from './entities/types';

export type PlayerId = 0 | 1;
export type Winner = PlayerId | 'draw' | null;
export interface HeroState {
  maxHealth: Stat;
  stats: EntityStats & { attack: Stat };
  attacksThisTurn: number;
  damage: number;
  armor: number;
  statuses: StoredStatus[];
  auraStatuses?: AuraStatus[];
  triggers: RegisteredTrigger[];
  destroyed?: boolean;
}
export interface PlayerStats extends EntityStats {
  heroPowerCost: Stat;
  tempMana: Stat;
  maxMana: Stat;
  manaPerTurn: Stat;
  handLimit: Stat;
  boardSlots: Stat;
  drawsPerTurn: Stat;
}
export interface PlayerState {
  hero: HeroState;
  heroPower: { cardId: string; usedThisTurn: boolean } | null;
  manaCrystals: number;
  manaSpent: number;
  overloadPending?: number;
  manaLocked?: number;
  stats: PlayerStats;
  deck: CardInstance[];
  hand: CardInstance[];
  secrets?: CardInstance[];
  board: MinionState[];
  graveyard: CardInstance[];
  fatigue: number;
  weapon: WeaponState | null;
  triggers: RegisteredTrigger[];
  counters: Record<string, number>;
  destroyed?: boolean;
}
export function availableMana(player: PlayerState): number {
  return Math.max(0, player.manaCrystals + getStat(player.stats.tempMana)
    - player.manaSpent - (player.manaLocked ?? 0));
}

export interface MatchState {
  pendingChoices: PendingChoice[];
  turnContinuation?: TurnContinuation;
  playContinuation?: { player: PlayerId; card: CardInstance };
  players: [PlayerState, PlayerState];
  activePlayer: PlayerId;
  turn: number;
  rng: RngState;
  nextInstanceId: number;
  nextModifierId: number;
  winner: Winner;
}

const stat = (base: number): Stat => ({ base, modifiers: [] });
function createPlayer(): PlayerState {
  return {
    hero: { maxHealth: stat(BALANCE.heroHealth), stats: { attack: stat(0) }, attacksThisTurn: 0, damage: 0, armor: 0, statuses: [], triggers: [] },
    heroPower: null,
    manaCrystals: 0, manaSpent: 0,
    stats: {
      heroPowerCost: stat(0),
      tempMana: stat(0),
      maxMana: stat(BALANCE.mana.maximum),
      manaPerTurn: stat(BALANCE.manaPerTurn),
      handLimit: stat(BALANCE.handLimit),
      boardSlots: stat(BALANCE.boardSlots),
      drawsPerTurn: stat(BALANCE.drawsPerTurn),
    },
    deck: [], hand: [], board: [], graveyard: [], fatigue: 0,
    weapon: null, triggers: [], counters: {},
  };
}

/** Unstarted state. dispatch(startMatch) initializes decks and offers both mulligans. */
export function createMatchState(): MatchState {
  return {
    pendingChoices: [], players: [createPlayer(), createPlayer()], activePlayer: 0, turn: 0,
    rng: createRng(0), nextInstanceId: 1, nextModifierId: 1, winner: null,
  };
}

export function getHeroHealth(hero: HeroState): number {
  return getStat(hero.maxHealth) - hero.damage;
}
