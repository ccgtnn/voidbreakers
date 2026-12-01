export interface Modifier {
  id: string;
  source: string;
  op: 'add' | 'set';
  value: number;
  duration: 'permanent' | 'thisTurn';
}

export interface Stat {
  base: number;
  modifiers: Modifier[];
}

export function getStat(stat: Stat): number {
  let value = stat.base;
  for (const modifier of stat.modifiers) {
    if (modifier.op === 'set') value = modifier.value;
  }
  for (const modifier of stat.modifiers) {
    if (modifier.op === 'add') value += modifier.value;
  }
  return Math.max(0, value);
}
