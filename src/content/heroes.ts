import type { CardClass } from '../effects/index';

export type HeroDef = {
  id: string;
  name: string;
  class: CardClass;
  faction: string;
  powerCardId: string;
  art: string;
};

export const heroes: HeroDef[] = [
  {
    id: 'virgil', name: 'Вергилий Арден', class: 'warrior', faction: 'protectorate',
    powerCardId: 'power-virgil', art: 'virgil',
  },
  {
    id: 'soladris', name: 'Соладрис', class: 'mage', faction: 'choir',
    powerCardId: 'power-soladris', art: 'soladris',
  },
  {
    id: 'kael', name: 'Командор Каэль Торн', class: 'paladin', faction: 'protectorate',
    powerCardId: 'power-kael', art: 'kael',
  },
  {
    id: 'irga', name: 'Ирга Хартра', class: 'hunter', faction: 'flawless',
    powerCardId: 'power-irga', art: 'irga',
  },
  {
    id: 'serafina', name: 'Сестра Серафина Вейл', class: 'priest', faction: 'choir',
    powerCardId: 'power-serafina', art: 'serafina',
  },
];

export function getHero(id: string): HeroDef | undefined {
  return heroes.find((hero) => hero.id === id);
}
