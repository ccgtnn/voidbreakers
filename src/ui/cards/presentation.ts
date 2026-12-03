import type { CardDef } from '../../effects/index';

/** Unknown/service cards deliberately have no URL so the view renders a fallback. */
export function artUrl(id: string): string | undefined {
  const hero = id === 'virgil' || id === 'soladris';
  if (hero) return `${import.meta.env.BASE_URL}art/heroes/${id}.webp`;
  if (id === 'power-virgil' || id === 'power-soladris') {
    return `${import.meta.env.BASE_URL}art/powers/${id}.webp`;
  }
  const match = /^(warrior|mage|neutral)-(\d{2})$/.exec(id);
  if (!match) return undefined;
  return `${import.meta.env.BASE_URL}art/cards/${match[1]}/${match[2]}.webp`;
}

export function statColor(value: number, base: number): 'increased' | 'decreased' | 'base' {
  return value > base ? 'increased' : value < base ? 'decreased' : 'base';
}

export function faction(card: CardDef): string {
  return card.class === 'warrior' || card.class === 'mage' ? card.class : 'neutral';
}
