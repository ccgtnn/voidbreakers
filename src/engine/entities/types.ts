import type { Ability, CardDef, Duration, EntityRef, Keyword, PlayerId, StatName, StatusName } from '../../effects/index';
import type { Stat } from '../stats';

export type CardCatalog = ReadonlyMap<string, CardDef>;
export type EntityStats = Partial<Record<StatName, Stat>>;
export interface StoredStatus { status: StatusName; duration: Duration; source: EntityRef; appliedOnTurn: number }
export interface RegisteredTrigger { ability: Ability; once: boolean; source: EntityRef; instanceId?: number }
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
