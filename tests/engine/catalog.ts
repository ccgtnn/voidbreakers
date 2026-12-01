import type { CardDef } from '../../src/effects/index';
import type { CardCatalog } from '../../src/engine/index';

export const definition = (id: string, overrides: Partial<CardDef> = {}): CardDef => ({
  id, name: id, type: 'minion', cost: 2, attack: 3, health: 5, class: 'neutral',
  rarity: 'common', keywords: [], abilities: [], auras: [], tags: [], ...overrides,
});
export const catalog: CardCatalog = new Map([
  ...Array.from({ length: 30 }, (_, i) => `card-${i}`), ...'abcdefgh',
].map((id) => [id, definition(id)]));
