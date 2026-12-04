import type {
  CardClass, CardType, Condition, Duration, Side, StatName, StatOp, StatusName,
  EntityRef, KeywordName, TargetSpec, Value,
} from './entities';
import type { Ability } from './cards';

export interface ChooseOption { label: string; effects: Effect[] }
export interface EffectContinuation { effects: Effect[]; chosenTarget?: EntityRef;
  eventTarget?: EntityRef }

export interface DiscoverPool { class?: CardClass; cardType?: CardType }
export type CardPosition = 'top' | 'bottom' | 'random';
type CardCreation = { cardId: string; pool?: never }
  | { pool: readonly string[]; cardId?: never };

export type Effect =
  | { type: 'damage'; target: TargetSpec; amount: Value; split?: boolean }
  | { type: 'heal'; target: TargetSpec; amount: Value }
  | { type: 'gainArmor'; amount: Value }
  | { type: 'loseArmor'; amount: Value }
  | { type: 'draw'; count: Value }
  | { type: 'copyFromDeck'; side: Side; count: Value }
  | { type: 'gainManaCrystal'; count: number; full: false }
  | { type: 'discard'; count: Value; random: true }
  | { type: 'destroy'; target: TargetSpec }
  | { type: 'takeControl'; target: TargetSpec }
  | { type: 'modifyStat'; target: TargetSpec; stat: StatName; op: StatOp;
      value: Value; duration: Duration }
  | { type: 'addKeyword'; target: TargetSpec; keyword: KeywordName; duration: Duration }
  | { type: 'addStatus'; target: TargetSpec; status: StatusName; duration: Duration }
  | { type: 'removeStatus'; target: TargetSpec; status: StatusName }
  | { type: 'equipWeapon'; cardId: string }
  | { type: 'transform'; target: TargetSpec; cardId: string }
  | { type: 'summon'; cardId: string; count: Value; pool?: never; distinct?: never }
  | { type: 'summon'; pool: readonly string[]; count?: Value; distinct?: boolean; cardId?: never }
  | ({ type: 'createCard'; zone: 'hand' | 'deck'; position?: CardPosition } & CardCreation)
  | { type: 'destroyWeapon'; side: Side }
  | { type: 'addTrigger'; ability: Ability; owner: 'source' | 'player'; once: boolean }
  | { type: 'if'; condition: Condition; then: Effect[]; else?: Effect[] }
  | { type: 'chooseOne'; options: ChooseOption[] }
  | { type: 'discover'; pool: DiscoverPool; then?: Effect[] };
