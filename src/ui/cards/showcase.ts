import { createCatalog } from '../../content/index';
import type { CardDef } from '../../effects/index';

const catalog = createCatalog();
function card(id: string): CardDef {
  const definition = catalog.get(id);
  if (!definition) throw new Error(`Showcase card missing: ${id}`);
  return definition;
}

export const showcaseHand = [
  'warrior-01', 'warrior-09', 'warrior-11', 'warrior-15',
  'mage-06', 'mage-15', 'neutral-18',
].map(card);

export const showcasePlayer = [
  { card: card('warrior-09') },
  { card: card('neutral-02'), taunt: true, divineShield: true },
  { card: card('mage-05'), frozen: true, health: 1, damaged: true },
  { card: card('warrior-15'), legendary: true, taunt: true },
  { card: card('neutral-14'), stealth: true },
];

export const showcaseEnemy = [
  { card: card('mage-12'), canAttack: true },
  { card: card('neutral-04'), canAttack: true, attack: 4 },
];
