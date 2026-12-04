import type { CardPosition, ChooseOption, DiscoverPool, Effect, EffectContinuation } from './types/effects';
import type { Ability } from './types/cards';
import type {
  KeywordName, CardType, Duration, EntityRef, Filter, PlayerId, StatName, StatOp, StatusName,
} from './types/entities';

/** Provenance belongs to the effect owner, independently of the target and historical source. */
export interface HealingOrigin {
  player: PlayerId;
  source: EntityRef;
  sourceType: CardType;
  /** Secondary Lifesteal healing/damage cannot generate Lifesteal again. */
  lifesteal?: true;
}

/** Engine owns state, legality, filtering, trigger dispatch and duration expiry. */
export interface EffectApi {
  query(filter: Filter, context: EffectContext): EntityRef[];
  random(): number;
  /** Amount is final; optional sourceType is retained for secondary Lifesteal healing. */
  damage(source: EntityRef, target: EntityRef, amount: number,
    sourceType?: CardType): void;
  /** A target list is one healing effect: snapshot conversion and amount before its hits. */
  heal(target: EntityRef | readonly EntityRef[], amount: number, origin?: HealingOrigin): void;
  getArmor(player: PlayerId): number;
  gainArmor(player: PlayerId, amount: number): void;
  loseArmor(player: PlayerId, amount: number): void;
  draw(player: PlayerId, count: number): void;
  /** Copy random deck instances into player's hand; engine owns RNG, cloning and capacity. */
  copyFromDeck?(player: PlayerId, fromPlayer: PlayerId, count: number): void;
  gainManaCrystal(player: PlayerId, count: number, full: false): void;
  discardRandom(player: PlayerId, count: number): void;
  chooseOne?(options: ChooseOption[], then: EffectContinuation[], context: EffectContext): boolean;
  discover?(player: PlayerId, pool: DiscoverPool, then: Effect[], context: EffectContext, continuation?: EffectContinuation[]): boolean | void;
  destroy(target: EntityRef): void;
  takeControl(player: PlayerId, target: EntityRef): void;
  /** Current live location; historical source records themselves remain unchanged. */
  currentRef?(target: EntityRef): EntityRef | undefined;
  /** Without mode, read the characteristic; current reads remaining health of a hero/minion. */
  readStat(target: EntityRef, stat: StatName, mode?: 'current'): number;
  addModifier(target: EntityRef, stat: StatName, op: StatOp, value: number,
    duration: Duration, source: EntityRef): void;
  addKeyword(target: EntityRef, keyword: KeywordName, duration: Duration, source: EntityRef): void;
  addStatus(target: EntityRef, status: StatusName, duration: Duration, source: EntityRef): void;
  removeStatus(target: EntityRef, status: StatusName): void;
  hasStatus(target: EntityRef, status: StatusName): boolean;
  equipWeapon(player: PlayerId, cardId: string): void;
  transform(target: EntityRef, cardId: string): void;
  summon(player: PlayerId, cardId: string): void;
  summonFromPool(player: PlayerId, pool: readonly string[], distinct: boolean): void;
  createCard(player: PlayerId, cardId: string, zone: 'hand' | 'deck',
    position?: CardPosition): void;
  destroyWeapon(player: PlayerId): void;
  spellDamage(player: PlayerId): number;
  counter(name: string, player: PlayerId): number;
  addTrigger(owner: EntityRef, ability: Ability, once: boolean, source: EntityRef): void;
}

export interface EffectContext {
  api: EffectApi;
  player: PlayerId;
  source: EntityRef;
  sourceType: CardType;
  chosenTarget?: EntityRef;
  eventTarget?: EntityRef;
  /** Apply one hit and resolve its death checkpoint using the action's trigger processor. */
  resolveDamageDeath?(target: EntityRef, hit: () => void): boolean;
}
