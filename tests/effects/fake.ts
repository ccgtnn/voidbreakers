import type {
  CardClass, CardDef, CardType, EffectApi, EffectContext, EntityRef, Filter,
  KeywordName, PlayerId, StatusName,
} from '../../src/effects/index';

export const source: EntityRef = { kind: 'minion', player: 0, instanceId: 1, zone: 'board' };
export const enemy: EntityRef = { kind: 'minion', player: 1, instanceId: 2, zone: 'board' };
export const friend: EntityRef = { kind: 'minion', player: 0, instanceId: 3, zone: 'board' };
export interface FakeEntity {
  ref: EntityRef;
  attack?: number;
  damaged?: boolean;
  cardType?: CardType;
  class?: CardClass;
  keywords?: KeywordName[];
  statuses?: StatusName[];
}
const same = (a: EntityRef, b: EntityRef): boolean =>
  a.kind === b.kind && a.player === b.player && a.instanceId === b.instanceId;

export class FakeApi implements EffectApi {
  calls: unknown[][] = [];
  entities: FakeEntity[] = [{ ref: source }, { ref: enemy }, { ref: friend }];
  armor: [number, number] = [27, 8];
  bonus = 2;
  counters: Record<string, [number, number]> = { played: [3, 7] };
  rolls = [0.75, 0.1, 0.5];
  private roll = 0;

  query(filter: Filter, context: EffectContext): EntityRef[] {
    this.calls.push(['query', filter, context]);
    let neighbours: EntityRef[] | undefined;
    if (filter.adjacentTo) {
      const center = filter.adjacentTo;
      const board = this.entities.filter(({ ref }) => ref.kind === 'minion'
        && ref.player === center.player && ref.zone === 'board').map(({ ref }) => ref);
      const index = board.findIndex((ref) => same(ref, center));
      neighbours = index < 0 ? [] : [board[index - 1], board[index + 1]].filter((ref) => ref !== undefined);
    }
    return this.entities.filter((entity) => {
      const { ref } = entity;
      if (filter.side && filter.side !== 'any'
          && (ref.player === context.player) !== (filter.side === 'friendly')) return false;
      if (filter.kind && (filter.kind === 'character'
        ? !['minion', 'hero'].includes(ref.kind) : ref.kind !== filter.kind)) return false;
      if (filter.zone && ref.zone !== filter.zone) return false;
      if (filter.cardType && entity.cardType !== filter.cardType) return false;
      if (filter.class && entity.class !== filter.class) return false;
      if (filter.keyword && !entity.keywords?.includes(filter.keyword)) return false;
      if (filter.status && !entity.statuses?.includes(filter.status)) return false;
      if (filter.damaged !== undefined && Boolean(entity.damaged) !== filter.damaged) return false;
      if (filter.attackAtLeast !== undefined && (entity.attack ?? 0) < filter.attackAtLeast) return false;
      if (filter.excludeSource && same(ref, context.source)) return false;
      return !neighbours || neighbours.some((neighbour) => same(ref, neighbour));
    }).map(({ ref }) => ref);
  }
  random(): number {
    const value = this.rolls[this.roll++ % this.rolls.length]!;
    this.calls.push(['random', value]);
    return value;
  }
  damage(source: EntityRef, target: EntityRef, amount: number): void { this.calls.push(['damage', source, target, amount]); }
  heal(target: Parameters<EffectApi['heal']>[0], amount: number): void {
    if ('kind' in target) this.calls.push(['heal', target, amount]);
    else for (const entry of target) this.heal(entry, amount);
  }
  getArmor(player: PlayerId): number {
    this.calls.push(['getArmor', player]);
    return this.armor[player];
  }
  gainArmor(...args: Parameters<EffectApi['gainArmor']>): void { this.calls.push(['gainArmor', ...args]); }
  loseArmor(...args: Parameters<EffectApi['loseArmor']>): void { this.calls.push(['loseArmor', ...args]); }
  draw(...args: Parameters<EffectApi['draw']>): void { this.calls.push(['draw', ...args]); }
  gainManaCrystal(...args: Parameters<EffectApi['gainManaCrystal']>): void { this.calls.push(['gainManaCrystal', ...args]); }
  discardRandom(...args: Parameters<EffectApi['discardRandom']>): void { this.calls.push(['discardRandom', ...args]); }
  discover(...args: Parameters<NonNullable<EffectApi['discover']>>): void { this.calls.push(['discover', ...args]); }
  destroy(...args: Parameters<EffectApi['destroy']>): void { this.calls.push(['destroy', ...args]); }
  takeControl(...args: Parameters<EffectApi['takeControl']>): void { this.calls.push(['takeControl', ...args]); }
  readStat(...[, stat]: Parameters<EffectApi['readStat']>): number {
    return stat === 'spellAndHeroPowerMultiplier' ? 1 : 0;
  }
  addModifier(...args: Parameters<EffectApi['addModifier']>): void { this.calls.push(['addModifier', ...args]); }
  addKeyword(...args: Parameters<EffectApi['addKeyword']>): void { this.calls.push(['addKeyword', ...args]); }
  addStatus(...args: Parameters<EffectApi['addStatus']>): void { this.calls.push(['addStatus', ...args]); }
  removeStatus(...args: Parameters<EffectApi['removeStatus']>): void { this.calls.push(['removeStatus', ...args]); }
  hasStatus(target: EntityRef, status: StatusName): boolean {
    this.calls.push(['hasStatus', target, status]);
    return this.entities.find(({ ref }) => same(ref, target))?.statuses?.includes(status) ?? false;
  }
  equipWeapon(...args: Parameters<EffectApi['equipWeapon']>): void { this.calls.push(['equipWeapon', ...args]); }
  transform(...args: Parameters<EffectApi['transform']>): void { this.calls.push(['transform', ...args]); }
  summon(...args: Parameters<EffectApi['summon']>): void { this.calls.push(['summon', ...args]); }
  summonFromPool(...args: Parameters<EffectApi['summonFromPool']>): void { this.calls.push(['summonFromPool', ...args]); }
  createCard(...args: Parameters<EffectApi['createCard']>): void { this.calls.push(['createCard', ...args]); }
  destroyWeapon(...args: Parameters<EffectApi['destroyWeapon']>): void { this.calls.push(['destroyWeapon', ...args]); }
  spellDamage(player: PlayerId): number {
    this.calls.push(['spellDamage', player]);
    return this.bonus;
  }
  counter(name: string, player: PlayerId): number {
    this.calls.push(['counter', name, player]);
    return this.counters[name]?.[player] ?? 0;
  }
  addTrigger(...args: Parameters<EffectApi['addTrigger']>): void { this.calls.push(['addTrigger', ...args]); }
  writes(): unknown[][] {
    const reads = ['query', 'random', 'getArmor', 'hasStatus', 'spellDamage', 'counter'];
    return this.calls.filter(([name]) => !reads.includes(name as string));
  }
}

export function context(api = new FakeApi(), overrides: Partial<EffectContext> = {}): EffectContext {
  return { api, source, player: 0, sourceType: 'minion', ...overrides };
}
export function card(overrides: Partial<CardDef> = {}): CardDef {
  return { id: 'fixture', name: 'Тест', type: 'spell', cost: 1, class: 'neutral',
    rarity: 'common', keywords: [], abilities: [], auras: [], tags: [], ...overrides };
}
