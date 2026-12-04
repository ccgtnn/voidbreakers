import type { TargetSpec } from '../types/entities';
import { filterText } from './targets';

export function controlText(target: TargetSpec): string {
  if (typeof target === 'string') return `Получите контроль над ${target === 'source' ? 'этим существом' : 'существом события'}`;
  const multiple = target.type === 'all' || target.type === 'chosenAndAdjacent'
    || target.type === 'random' && target.count !== 1;
  const selection = target.type === 'all' ? 'всеми существами'
    : target.type === 'random' ? multiple ? `${target.count} случайными существами` : 'случайным существом'
    : multiple ? 'выбранным существом и его соседями' : 'выбранным существом';
  const side = target.filter.side === 'enemy' ? ' соперника' : target.filter.side === 'friendly' ? ' под вашим контролем' : '';
  const extra = Object.keys(target.filter).some(key => !['kind', 'side', 'zone'].includes(key));
  return `Получите контроль над ${selection}${side}${extra ? ` (${filterText(target.filter)})` : ''}`;
}
