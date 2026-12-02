export type DeckDef = {
  id: string;
  name: string;
  hero: 'virgil' | 'soladris';
  cards: string[];
};

export const starterDecks: DeckDef[] = [
  {
    id: 'starter-virgil',
    name: 'Бастион Ардена',
    hero: 'virgil',
    cards: [
      'warrior-01', 'warrior-01',
      'warrior-02',
      'warrior-03', 'warrior-03',
      'warrior-04', 'warrior-04',
      'warrior-05', 'warrior-05',
      'warrior-06', 'warrior-06',
      'warrior-07', 'warrior-07',
      'warrior-08',
      'warrior-09', 'warrior-09',
      'warrior-10',
      'warrior-11',
      'warrior-12',
      'warrior-13',
      'warrior-14',
      'warrior-15',
      'neutral-05',
      'neutral-11', 'neutral-11',
      'neutral-13', 'neutral-13',
      'neutral-14',
      'neutral-12',
      'neutral-04',
    ],
  },
  {
    id: 'starter-soladris',
    name: 'Тишина льда',
    hero: 'soladris',
    cards: [
      'mage-01', 'mage-01',
      'mage-02', 'mage-02',
      'mage-03',
      'mage-05', 'mage-05',
      'mage-06', 'mage-06',
      'mage-07',
      'mage-08',
      'mage-09', 'mage-09',
      'mage-10',
      'mage-11',
      'mage-12', 'mage-12',
      'mage-13', 'mage-13',
      'mage-14',
      'mage-15',
      'mage-16',
      'neutral-03', 'neutral-03',
      'neutral-06',
      'neutral-15',
      'neutral-04',
      'neutral-12',
      'neutral-13',
      'neutral-16',
    ],
  },
];

export function getDeck(id: string): DeckDef | undefined {
  return starterDecks.find((deck) => deck.id === id);
}
