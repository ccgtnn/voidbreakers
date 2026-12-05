export const BALANCE = {
  heroHealth: 30,
  mana: { initial: 1, maximum: 10 },
  manaPerTurn: 1,
  drawsPerTurn: 1,
  boardSlots: 7,
  secretSlots: 5,
  handLimit: 10,
  deckSize: 30,
  maxCopies: 2,
  maxLegendaryCopies: 1,
  openingHand: { first: 3, second: 4, secondReceivesCoin: true },
} as const;
