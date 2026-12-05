import { plural } from './quantity';
import type { Duration, KeywordName, StatName, StatusName } from '../types/entities';

export const keywordNames: Record<KeywordName, string> = {
  taunt: 'Провокация', divineShield: 'Божественный щит', spellDamage: 'Урон от заклинаний +1',
  charge: 'Рывок', rush: 'Натиск', windfury: 'Неистовство ветра', lifesteal: 'Похищение жизни',
  poisonous: 'Яд', stealth: 'Маскировка', reborn: 'Перерождение', elusive: 'Неуловимость',
};
export const statusNames: Record<StatusName, string> = {
  frozen: 'Заморозка', immune: 'Неуязвимость', stealth: 'Маскировка', poisonous: 'Яд',
  lifesteal: 'Похищение жизни', silenced: 'Немота', bleeding: 'Кровотечение', dormant: 'Спячка',
};
export const statNames: Record<StatName, string> = {
  maxSecrets: 'активных секретов',
  attack: 'атаки', health: 'здоровья', cost: 'стоимости', durability: 'прочности',
  maxMana: 'максимальной маны', manaPerTurn: 'маны за ход', handLimit: 'лимита руки',
  boardSlots: 'мест на столе', drawsPerTurn: 'карт за ход', turnTime: 'секунд на ход',
  spellDamage: 'урона от заклинаний', heroPowerCost: 'стоимости силы героя', tempMana: 'временной маны',
  healingToDamage: 'преобразования лечения в урон',
  spellAndHeroPowerMultiplier: 'множителя урона и исцеления заклинаний и силы героя',
};

export function durationText(duration: Duration): string {
  if (typeof duration === 'object') return `на ${duration.turns} ${plural(duration.turns, ['ход', 'хода', 'ходов'])}`;
  const names: Record<Exclude<Duration, object>, string> = {
    permanent: '', thisTurn: 'до конца хода', nextTurn: 'на следующий ход',
    whileSourceAlive: 'пока источник жив',
  };
  return names[duration];
}

export const lowerFirst = (text: string): string => text.charAt(0).toLocaleLowerCase('ru') + text.slice(1);
export const upperFirst = (text: string): string => text.charAt(0).toLocaleUpperCase('ru') + text.slice(1);
export const sentence = (text: string): string => text.trim() ? `${upperFirst(text.trim())}.` : '';
export const signed = (value: number): string => value < 0 ? `−${Math.abs(value)}` : `+${value}`;
