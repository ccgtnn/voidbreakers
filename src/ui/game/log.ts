import type { MatchEvent } from '../../engine/index';

const labels: Record<MatchEvent['type'], string> = {
  secretSet: 'Секрет установлен', secretRevealed: 'Секрет раскрыт',
  statusGained: 'Получено:', statusLost: 'Снято:',
  matchStarted: '⚑ Матч', turnStarted: '▶ Ход', turnEnded: '■ Конец хода',
  mulliganOffered: '↻ Выбор руки', mulliganDone: '✓ Рука готова',
  overloaded: '◈ Перегрузка', manaLocked: '◈ Мана заблокирована',
  minionTransformed: '✧ Превращение',
  minionControlChanged: 'Смена контроля',
  manaGained: '◈ Мана', cardDrawn: '▣ Добор', cardBurned: '♨ Карта сгорела',
  cardDiscarded: '▣ Сброс карты',
  cardCreated: '✧ Новая карта', fatigueDamage: '☠ Усталость', heroDamaged: '♥ Урон герою',
  shieldPopped: '◇ Щит снят', minionDamaged: '⚔ Урон', healed: '✚ Лечение',
  armorGained: '⬟ Броня', armorLost: '⬟ Броня снята', minionSummoned: '✦ Призыв',
  cardPlayed: '▣ Карта', minionDied: '☠ Гибель', weaponEquipped: '⚔ Оружие',
  weaponDestroyed: '⚔ Оружие сломано', matchEnded: '⚑ Матч окончен',
  heroPowerUsed: '✦ Сила героя', discoverOffered: '✧ Выбор', discoverChosen: '✓ Выбрано',
  triggerLimitReached: '… Лимит эффектов', spellResolved: '✧ Заклинание',
  attackDeclared: '⚔ Атака', attackCompleted: '✓ Атака завершена', unfrozen: '☀ Разморозка',
};

const statusLabels: Record<Extract<MatchEvent, { type: 'statusGained' }>['status'], string> = {
  frozen: 'Заморозка', immune: 'Неуязвимость', stealth: 'Маскировка',
  poisonous: 'Яд', lifesteal: 'Похищение жизни', silenced: 'Безмолвие',
  bleeding: 'Кровотечение', dormant: 'Спячка', taunt: 'Провокация',
  divineShield: 'Божественный щит', charge: 'Рывок', rush: 'Натиск',
  windfury: 'Неистовство ветра', reborn: 'Перерождение', elusive: 'Неуловимость',
};

export function eventLabel(event: MatchEvent): string {
  const detail = 'status' in event ? ` ${statusLabels[event.status]}`
    : 'amount' in event ? ` ${event.amount}`
    : 'turn' in event ? ` ${event.turn}` : '';
  // Do not expose drawn card names in the shared hot-seat journal.
  return labels[event.type] + detail;
}
