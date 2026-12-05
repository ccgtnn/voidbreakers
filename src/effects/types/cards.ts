import type {
  CardClass, CardType, Filter, Keyword, KeywordName, Side, StatName, StatOp, Tribe, Value, Zone,
} from './entities';
import type { Effect } from './effects';

export type TriggerEvent = 'battlecry' | 'spell' | 'deathrattle' | 'damaged' | 'healed'
  | 'dealtDamage' | 'beforeAttack' | 'afterAttack' | 'turnStart' | 'turnEnd' | 'afterSpell'
  | 'cardDrawn' | 'cardPlayed' | 'minionSummoned' | 'minionDied' | 'secretRevealed';
export interface Trigger {
  on: TriggerEvent;
  who?: 'source' | Side | 'any';
  whose?: Side | 'any';
  tribe?: Tribe;
  targetKind?: Filter['kind'];
  activeIn?: Zone[];
}
export interface Ability { trigger: Trigger; effects: Effect[] }
export type Aura = ({ stat: StatName; op: StatOp; value: Value; keyword?: never; status?: never }
  | { keyword: KeywordName; stat?: never; op?: never; value?: never; status?: never }
  | { status: 'immune'; stat?: never; op?: never; value?: never; keyword?: never }) & {
  scope: Filter | 'source';
  condition?: 'whileDamaged' | 'opponentTurn';
}
export interface CardDef {
  id: string;
  name: string;
  type: CardType;
  cost: number;
  overload?: number;
  secret?: Ability;
  class: CardClass;
  tribes?: Tribe[];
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
