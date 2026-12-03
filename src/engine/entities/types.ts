import type { Expiry } from './expiry';
import type { Ability, CardDef, CardType, Duration, EntityRef, Keyword, KeywordName, PlayerId, StatName, StatusName } from '../../effects/index';
import type { Stat } from '../stats';

export type CardCatalog = ReadonlyMap<string, CardDef>;
export type EntityStats = Partial<Record<StatName, Stat>>;
export interface StoredStatus extends Expiry { status: StatusName; duration: Duration; source: EntityRef; appliedOnTurn: number }
export interface AuraStatus { status: 'immune'; id: string }
export interface AuraKeyword { keyword: KeywordName; id: string; consumed?: boolean }
export interface GrantedKeyword extends Expiry { keyword: KeywordName; duration: Duration; source: EntityRef }
export interface RegisteredTrigger { ability: Ability; once: boolean; source: EntityRef; sourceType: CardType; instanceId?: number }
export interface CardInstance {
  instanceId: number;
  cardId: string;
  stats: EntityStats;
  destroyed?: boolean;
  triggers?: RegisteredTrigger[];
}
export interface MinionState {
  instanceId: number;
  cardId: string;
  owner: PlayerId;
  stats: EntityStats & { attack: Stat; health: Stat; cost: Stat };
  damage: number;
  keywords: Keyword[];
  grantedKeywords?: GrantedKeyword[];
  auraKeywords?: AuraKeyword[];
  auraStatuses?: AuraStatus[];
  statuses: StoredStatus[];
  summonedOnTurn: number;
  attacksThisTurn: number;
  triggers: RegisteredTrigger[];
  destroyed?: boolean;
}
export interface WeaponState {
  instanceId: number;
  cardId: string;
  stats: EntityStats & { attack: Stat; durability: Stat };
  destroyed?: boolean;
  triggers?: RegisteredTrigger[];
}
