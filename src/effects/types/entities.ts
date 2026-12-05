export type PlayerId = 0 | 1;
export type Tribe = 'beast' | 'mech';
export type Side = 'friendly' | 'enemy';
export type Zone = 'hand' | 'deck' | 'graveyard' | 'board' | 'secret';
export type CardType = 'minion' | 'spell' | 'weapon' | 'heroPower';
export type CardClass = 'warrior' | 'mage' | 'paladin' | 'hunter' | 'priest' | 'neutral';
export type EntityKind = 'minion' | 'hero' | 'weapon' | 'player' | 'card';

export interface EntityRef {
  kind: EntityKind;
  player: PlayerId;
  instanceId?: number;
  zone?: Zone;
}

export type StatName = 'attack' | 'health' | 'cost' | 'durability' | 'maxMana'
  | 'manaPerTurn' | 'handLimit' | 'boardSlots' | 'drawsPerTurn' | 'turnTime'
  | 'spellDamage' | 'heroPowerCost' | 'tempMana' | 'healingToDamage'
  | 'spellAndHeroPowerMultiplier' | 'maxSecrets';
export type StatOp = 'add' | 'set' | 'multiply' | 'min' | 'max';
export type Duration = 'permanent' | 'thisTurn' | 'nextTurn'
  | { turns: number } | 'whileSourceAlive';
export type StatusName = 'frozen' | 'immune' | 'stealth' | 'poisonous'
  | 'lifesteal' | 'silenced' | 'bleeding' | 'dormant';
export type KeywordName = 'taunt' | 'divineShield' | 'spellDamage' | 'charge'
  | 'rush' | 'windfury' | 'lifesteal' | 'poisonous' | 'stealth' | 'reborn' | 'elusive';
export type Keyword = KeywordName | { type: 'spellDamage'; amount: number };

/** Every supplied field is ANDed; side is relative to context.player. */
export interface Filter {
  /** Exclude entities matching the entire nested filter. */
  not?: Filter;
  side?: Side | 'any';
  kind?: EntityKind | 'character';
  zone?: Zone;
  cardType?: CardType;
  class?: CardClass;
  tribe?: Tribe;
  keyword?: KeywordName;
  status?: StatusName;
  damaged?: boolean;
  attackAtLeast?: number;
  excludeSource?: boolean;
  /** Board neighbours in engine order, excluding this entity itself. */
  adjacentTo?: EntityRef;
  adjacentToSource?: true;
}

export type TargetSpec = 'source' | 'friendlyHero' | 'enemyHero'
  | 'friendlyPlayer' | 'enemyPlayer' | 'eventTarget'
  | { type: 'chosen'; filter: Filter }
  | { type: 'all'; filter: Filter }
  | { type: 'random'; filter: Filter; count: number }
  | { type: 'chosenAndAdjacent'; filter: Filter };

export type Value = number
  | { type: 'targetStat'; stat: 'attack' | 'health' }
  | { type: 'armor'; of: Side; multiplier?: number; max?: number }
  | { type: 'count'; filter: Filter; multiplier?: number; max?: number }
  | { type: 'counter'; name: string; of: Side };
export type Condition = { type: 'countAtLeast'; filter: Filter; value: number }
  | { type: 'targetMatches'; filter: Filter }
  | { type: 'targetDied' }
  | { type: 'counterAtLeast'; name: string; value: number };
