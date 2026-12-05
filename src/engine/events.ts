import type { CardInstance, PlayerId, Winner } from './state';
import type { CardType, EntityRef, KeywordName, StatusName } from '../effects/index';

export type StatusProperty = StatusName | Exclude<KeywordName, 'spellDamage'>;

export type MatchEvent =
  | { type: 'secretSet'; player: PlayerId; instanceId: number }
  | { type: 'secretRevealed'; player: PlayerId; card: CardInstance }
  | { type: 'minionControlChanged'; fromPlayer: PlayerId; player: PlayerId; target: EntityRef }
  | { type: 'statusGained'; target: EntityRef; status: StatusProperty; source?: EntityRef }
  | { type: 'statusLost'; target: EntityRef; status: StatusProperty; reason: 'expired' | 'removed' | 'consumed' | 'silenced' }
  | { type: 'heroPowerUsed'; player: PlayerId; cardId: string; target?: EntityRef }
  | { type: 'discoverOffered'; player: PlayerId; options: string[] }
  | { type: 'discoverChosen'; player: PlayerId; index: number; cardId: string; auto?: boolean }
  | { type: 'mulliganOffered'; player: PlayerId; options: number[] }
  | { type: 'mulliganDone'; player: PlayerId; replace: number[] }
  | { type: 'triggerLimitReached' }
  | { type: 'spellResolved'; player: PlayerId; card: CardInstance }
  | { type: 'attackDeclared' | 'attackCompleted'; attacker: EntityRef; defender: EntityRef }
  | { type: 'unfrozen'; target: EntityRef }
  | { type: 'matchStarted'; firstPlayer: PlayerId }
  | { type: 'turnStarted'; player: PlayerId; turn: number }
  | { type: 'manaGained'; player: PlayerId; amount: number; manaCrystals: number }
  | { type: 'overloaded'; player: PlayerId; amount: number }
  | { type: 'manaLocked'; player: PlayerId; amount: number }
  | { type: 'minionTransformed'; target: EntityRef; fromInstanceId: number; fromCardId: string; toCardId: string }
  | { type: 'cardDrawn'; player: PlayerId; card: CardInstance }
  | { type: 'cardBurned'; player: PlayerId; card: CardInstance }
  | { type: 'cardDiscarded'; player: PlayerId; card: CardInstance }
  | { type: 'cardCreated'; player: PlayerId; zone: 'hand' | 'deck'; card: CardInstance }
  | { type: 'fatigueDamage'; player: PlayerId; amount: number }
  | { type: 'heroDamaged'; source?: EntityRef; sourceType?: CardType; player: PlayerId; amount: number; armorAbsorbed: number; healthDamage: number }
  | { type: 'turnEnded'; player: PlayerId; turn: number }
  | { type: 'shieldPopped'; source: EntityRef; target: EntityRef }
  | { type: 'minionDamaged'; source: EntityRef; sourceType?: CardType; target: EntityRef; amount: number }
  | { type: 'healed'; target: EntityRef; amount: number }
  | { type: 'armorGained' | 'armorLost'; player: PlayerId; amount: number }
  | { type: 'minionSummoned'; player: PlayerId; target: EntityRef; cardId: string }
  | { type: 'cardPlayed'; player: PlayerId; card: CardInstance; target?: EntityRef }
  | { type: 'minionDied'; player: PlayerId; instanceId: number; cardId: string }
  | { type: 'weaponEquipped'; player: PlayerId; instanceId: number; cardId: string }
  | { type: 'weaponDestroyed'; player: PlayerId; instanceId: number; cardId: string }
  | { type: 'matchEnded'; winner: Exclude<Winner, null> };
