import type { Expiry } from './entities/expiry';
import type { Duration, EntityRef, StatOp } from '../effects/index';

export interface Modifier extends Expiry {
  aura?: true;
  id: string;
  source: EntityRef;
  op: StatOp;
  value: number;
  duration: Duration;
}

export interface Stat {
  base: number;
  modifiers: Modifier[];
}

export const createStat = (base: number): Stat => ({ base, modifiers: [] });

export function getStat(stat: Stat): number {
  if (!stat.modifiers.length) return Math.max(0, Math.floor(stat.base));
  let value = stat.base;
  for (const modifier of stat.modifiers) {
    if (modifier.op === 'set') value = modifier.value;
  }
  const baseline = value;
  for (const op of ['multiply', 'add', 'max', 'min'] as const) {
    for (const modifier of stat.modifiers) {
      if (modifier.op !== op) continue;
      if (op === 'multiply') value *= modifier.value;
      if (op === 'add') value += modifier.value;
      if (op === 'max') value = Math.max(value, Math.min(modifier.value, baseline));
      if (op === 'min') value = Math.min(value, modifier.value);
    }
  }
  return Math.max(0, Math.floor(value));
}
