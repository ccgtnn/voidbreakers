import { getHero } from '../../content/index';

/** CardArt handles IDs without a URL and missing image files. */
export function artUrl(id: string): string | undefined {
  if (id === 'coin') return `${import.meta.env.BASE_URL}art/coin/coin.webp`;
  const hero = getHero(id);
  if (hero) return `${import.meta.env.BASE_URL}art/heroes/${hero.art}.webp`;
  if (/^power-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
    return `${import.meta.env.BASE_URL}art/powers/${id}.webp`;
  }
  const match = /^([a-z][a-z0-9]*)-(t?\d{2})$/.exec(id);
  if (!match) return undefined;
  return `${import.meta.env.BASE_URL}art/cards/${match[1]}/${match[2]}.webp`;
}

export function statColor(value: number, base: number): 'increased' | 'decreased' | 'base' {
  return value > base ? 'increased' : value < base ? 'decreased' : 'base';
}

const classColors = new Set([
  'warrior', 'paladin', 'mage', 'priest', 'hunter', 'engineer',
  'rogue', 'demonhunter', 'shaman', 'druid', 'warlock', 'deathknight', 'neutral',
]);

const factionColors = new Map([
  ['protectorate', 'warrior'],
  ['choir', 'mage'],
  ['flawless', 'hunter'],
  ['free-captains', 'rogue'],
  ['overgrowth', 'shaman'],
  ['void', 'warlock'],
]);

export function classColor(entry: { class: string; faction?: string }): string {
  if (classColors.has(entry.class)) return entry.class;
  return factionColors.get(entry.faction ?? '') ?? 'neutral';
}
