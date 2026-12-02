import type { MatchEvent } from '../../engine/index';

const labels: Record<MatchEvent['type'], string> = {
  matchStarted: '⚑ Матч', turnStarted: '▶ Ход', turnEnded: '■ Конец хода',
  mulliganOffered: '↻ Выбор руки', mulliganDone: '✓ Рука готова',
  manaGained: '◈ Мана', cardDrawn: '▣ Добор', cardBurned: '♨ Карта сгорела',
  cardCreated: '✧ Новая карта', fatigueDamage: '☠ Усталость', heroDamaged: '♥ Урон герою',
  shieldPopped: '◇ Щит снят', minionDamaged: '⚔ Урон', healed: '✚ Лечение',
  armorGained: '⬟ Броня', armorLost: '⬟ Броня снята', minionSummoned: '✦ Призыв',
  cardPlayed: '▣ Карта', minionDied: '☠ Гибель', weaponEquipped: '⚔ Оружие',
  weaponDestroyed: '⚔ Оружие сломано', matchEnded: '⚑ Матч окончен',
  heroPowerUsed: '✦ Сила героя', discoverOffered: '✧ Выбор', discoverChosen: '✓ Выбрано',
  triggerLimitReached: '… Лимит эффектов', spellResolved: '✧ Заклинание',
  attackDeclared: '⚔ Атака', attackCompleted: '✓ Атака завершена', unfrozen: '☀ Разморозка',
};

export function eventLabel(event: MatchEvent): string {
  const detail = 'amount' in event ? ` ${event.amount}`
    : 'turn' in event ? ` ${event.turn}` : '';
  // Do not expose drawn card names in the shared hot-seat journal.
  return labels[event.type] + detail;
}
