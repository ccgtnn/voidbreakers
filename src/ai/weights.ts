export interface Weights {
  heroHealth: number;
  minionAttack: number;
  minionHealth: number;
  weapon: number;
  handCard: number;
  taunt: number;
  divineShield: number;
  spellDamage: number;
  charge: number;
  rush: number;
  windfury: number;
  lifesteal: number;
  poisonous: number;
  stealth: number;
  reborn: number;
  elusive: number;
}

export const DEFAULT_WEIGHTS: Readonly<Weights> = Object.freeze({
  heroHealth: 1, // Единица здоровья или брони героя.
  minionAttack: 2, // Атака существа: давление и размены.
  minionHealth: 3, // Оставшееся здоровье: сохранение стола важнее урона герою.
  weapon: 1, // Запас урона оружия: атака × оставшаяся прочность.
  handCard: 1, // Одна карта в руке, независимо от её содержимого.
  taunt: 1, // Провокация защищает героя и соседей.
  divineShield: 3, // Щит поглощает один удар.
  spellDamage: 1, // Каждая единица силы заклинаний.
  charge: 1, // Рывок даёт немедленную атаку.
  rush: 0.5, // Натиск даёт немедленный размен.
  windfury: 2, // Неистовство ветра даёт дополнительную атаку.
  lifesteal: 1, // Похищение жизни восстанавливает здоровье.
  poisonous: 3, // Яд угрожает любому существу.
  stealth: 1, // Маскировка защищает до первой атаки.
  reborn: 2, // Возрождение сохраняет присутствие на столе.
  elusive: 1, // Защита от направленных заклинаний и способностей.
});
