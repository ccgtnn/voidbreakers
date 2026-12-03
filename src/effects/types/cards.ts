import type {
  CardClass, CardType, Filter, Keyword, Side, StatName, StatOp, Value, Zone,
} from './entities';
import type { Effect } from './effects';

export type TriggerEvent = 'battlecry' | 'spell' | 'deathrattle' | 'damaged'
  | 'dealtDamage' | 'beforeAttack' | 'afterAttack' | 'turnStart' | 'turnEnd' | 'afterSpell'
  | 'cardDrawn' | 'cardPlayed' | 'minionSummoned' | 'minionDied';
export interface Trigger {
  on: TriggerEvent;
  who?: 'source' | Side | 'any';
  whose?: Side | 'any';
  targetKind?: Filter['kind'];
  activeIn?: Zone[];
}
export interface Ability { trigger: Trigger; effects: Effect[] }
export interface Aura {
  stat: StatName;
  op: StatOp;
  value: Value;
  scope: Filter | 'source';
  condition?: 'whileDamaged' | 'opponentTurn';
}
export interface CardDef {
  id: string;
  name: string;
  type: CardType;
  cost: number;
  class: CardClass;
  faction?: string;
  rarity: 'free' | 'common' | 'rare' | 'epic' | 'legendary';
  attack?: number;
  health?: number;
  durability?: number;
  keywords: Keyword[];
  abilities: Ability[];
  auras: Aura[];
  tags: string[];
  token?: boolean;
}
