import type { CardInstance, PlayerId, Winner } from './state';

export type MatchEvent =
  | { type: 'matchStarted'; firstPlayer: PlayerId }
  | { type: 'turnStarted'; player: PlayerId; turn: number }
  | { type: 'manaGained'; player: PlayerId; amount: number; manaCrystals: number }
  | { type: 'cardDrawn'; player: PlayerId; card: CardInstance }
  | { type: 'cardBurned'; player: PlayerId; card: CardInstance }
  | { type: 'fatigueDamage'; player: PlayerId; amount: number }
  | { type: 'heroDamaged'; player: PlayerId; amount: number; armorAbsorbed: number; healthDamage: number }
  | { type: 'turnEnded'; player: PlayerId; turn: number }
  | { type: 'matchEnded'; winner: Exclude<Winner, null> };
