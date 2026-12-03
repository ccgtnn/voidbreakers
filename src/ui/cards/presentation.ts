import { getHero, type HeroDef } from '../../content/index';
import type { CardDef } from '../../effects/index';

/** Unknown/service cards deliberately have no URL so the view renders a fallback. */
export function artUrl(id: string): string | undefined {
  const hero = getHero(id);
  if (hero) return `${import.meta.env.BASE_URL}art/heroes/${hero.art}.webp`;
  if (/^power-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
    return `${import.meta.env.BASE_URL}art/powers/${id}.webp`;
  }
  const match = /^(warrior|mage|neutral)-(\d{2})$/.exec(id);
  if (!match) return undefined;
  return `${import.meta.env.BASE_URL}art/cards/${match[1]}/${match[2]}.webp`;
}

export function statColor(value: number, base: number): 'increased' | 'decreased' | 'base' {
  return value > base ? 'increased' : value < base ? 'decreased' : 'base';
}

export function faction(entry: CardDef | HeroDef): string {
  return entry.class === 'warrior' || entry.class === 'mage'
    ? entry.class
    : entry.faction ?? 'neutral';
}
