import type { CardDef } from '../../effects/index';

export type SpellElement = 'frost' | 'arcane' | 'fire' | 'heal' | 'armor' | 'physical' | 'shadow';
export type EntranceKind = 'default' | 'legendary' | `personal:${string}`;
/** Reserved for authored card entrances; no per-card entrance overrides yet. */
export const PERSONAL_ENTRANCES: Readonly<Partial<Record<string, EntranceKind>>> = {};
export const SPELL_ELEMENTS: Readonly<Partial<Record<string, SpellElement>>> = {
  'warrior-01': 'armor', 'warrior-02': 'armor', 'warrior-03': 'physical',
  'warrior-05': 'physical', 'warrior-06': 'armor', 'warrior-08': 'armor', 'warrior-12': 'physical',
  'mage-01': 'arcane', 'mage-02': 'frost', 'mage-03': 'arcane', 'mage-06': 'frost',
  'mage-07': 'frost', 'mage-08': 'arcane', 'mage-09': 'arcane', 'mage-10': 'frost',
  'mage-11': 'frost', 'mage-13': 'arcane', 'mage-14': 'frost', coin: 'arcane',
  'paladin-02': 'arcane', 'paladin-04': 'heal', 'paladin-05': 'arcane', 'paladin-07': 'arcane',
  'paladin-09': 'arcane', 'paladin-10': 'arcane', 'paladin-12': 'arcane',
  'hunter-01': 'arcane', 'hunter-02': 'arcane', 'hunter-05': 'arcane', 'hunter-06': 'arcane',
  'hunter-07': 'arcane', 'hunter-09': 'arcane', 'hunter-11': 'arcane',
  'priest-01': 'arcane', 'priest-02': 'arcane', 'priest-04': 'arcane', 'priest-05': 'arcane',
  'priest-06': 'arcane', 'priest-07': 'arcane', 'priest-08': 'arcane', 'priest-11': 'arcane',
  'priest-13': 'arcane', 'priest-15': 'arcane',
};
export const CLASS_ELEMENTS = { mage: 'arcane', warrior: 'physical', paladin: 'arcane', hunter: 'physical', priest: 'arcane', neutral: 'arcane' } as const;
export const entranceKind = (card: Pick<CardDef, 'id' | 'rarity'>): EntranceKind =>
  PERSONAL_ENTRANCES[card.id] ?? (card.rarity === 'legendary' ? 'legendary' : 'default');
export const spellElement = (card: Pick<CardDef, 'id' | 'class'>): SpellElement =>
  SPELL_ELEMENTS[card.id] ?? CLASS_ELEMENTS[card.class];

/** Authored wave renderers; IDs are presentation data only. */
export const WAVE_APPEARANCES: Readonly<Partial<Record<string, 'priest-discharge'>>> = {
  'priest-11': 'priest-discharge',
};

/** Authored projectile selection is presentation data, never a gameplay rule. */
export const PROJECTILE_APPEARANCES: Readonly<Partial<Record<string, 'priest-ray'>>> = {
  'priest-02': 'priest-ray',
};
