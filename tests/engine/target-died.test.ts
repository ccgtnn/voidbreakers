import { expect, test } from 'vitest';
import { describeCard, validateCard } from '../../src/effects/index';
import type { Effect, EntityRef } from '../../src/effects/index';
import { getMinionHealth, legalActions } from '../../src/engine/index';
import { definition, fixture } from './audit2/fixture';

const hit = { type: 'damage', amount: 1, target: { type: 'chosen', filter: { kind: 'minion' } } } satisfies Effect;
const drawIfDead = { type: 'if', condition: { type: 'targetDied' }, then: [{ type: 'draw', count: 1 }] } satisfies Effect;
const coil = definition('test-mortal-coil', {
  name: 'Смертельный сглаз',
  type: 'spell',
  cost: 1,
  abilities: [{ trigger: { on: 'spell' }, effects: [hit, drawIfDead] }],
});

function playFromLegalActions(f: ReturnType<typeof fixture>, target: EntityRef) {
  const instanceId = f.put(coil.id);
  const action = legalActions(f.state, f.catalog, 0).find((action) => action.type === 'playCard'
    && action.instanceId === instanceId && action.target?.instanceId === target.instanceId);
  expect(action).toBeDefined();
  return f.run(action!);
}

test('describes and validates damage followed by targetDied', () => {
  expect(describeCard(coil)).toBe('Нанесите 1 ед. урона существу. Если оно погибает, возьмите карту.');
  expect(validateCard(coil)).toEqual([]);
});

test('validation requires adjacent single-minion damage in each list', () => {
  const withEffects = (effects: Effect[]) => ({ ...coil, abilities: [{ trigger: { on: 'spell' as const }, effects }] });
  expect(validateCard(withEffects([drawIfDead]))).toEqual([expect.stringContaining('immediately follow')]);
  const areaHit = { ...hit, target: { type: 'all', filter: { kind: 'minion' } } } satisfies Effect;
  expect(validateCard(withEffects([areaHit, drawIfDead]))).toEqual([expect.stringContaining('immediately follow')]);
  const nested = { type: 'if', condition: { type: 'counterAtLeast', name: 'test', value: 0 }, then: [drawIfDead] } satisfies Effect;
  expect(validateCard(withEffects([hit, nested]))).toEqual([expect.stringContaining('same list')]);
});

test('lethal damage resolves deathrattle once before drawing and finishing the spell', () => {
  const rattler = definition('rattler', { health: 1, abilities: [
    { trigger: { on: 'deathrattle' }, effects: [{ type: 'gainArmor', amount: 2 }] },
  ] });
  const f = fixture([coil, rattler]);
  const target = f.summon(rattler.id, 1);
  const drawnId = f.put('unit', 0, 'deck');
  const { state, events } = playFromLegalActions(f, target);

  expect(events.map(({ type }) => type)).toEqual([
    'cardPlayed', 'minionDamaged', 'minionDied', 'armorGained', 'cardDrawn', 'spellResolved',
  ]);
  expect(events[2]).toMatchObject({ player: target.player, instanceId: target.instanceId });
  expect(state.players[1].hero.armor).toBe(2);
  expect(state.players[0].hand.map(({ instanceId }) => instanceId)).toEqual([drawnId]);
});

test.each([
  { protection: 'nonlethal', health: 2, remaining: 1, damaged: true, popped: false },
  { protection: 'divineShield', health: 1, remaining: 1, damaged: false, popped: true },
  { protection: 'immune', health: 1, remaining: 1, damaged: false, popped: false },
])('$protection leaves the target alive and the deck untouched', ({ protection, health, remaining, damaged, popped }) => {
  const unit = definition('protected', { health, keywords: protection === 'divineShield' ? ['divineShield'] : [] });
  const f = fixture([coil, unit]);
  const target = f.summon(unit.id, 1);
  f.put('unit', 0, 'deck');
  if (protection === 'immune') f.api.addStatus(target, 'immune', 'permanent', target);
  const { state, events } = playFromLegalActions(f, target);

  expect(state.players[1].board.map(getMinionHealth)).toEqual([remaining]);
  expect(state.players[0].deck).toHaveLength(1);
  expect(events.some(event => event.type === 'minionDamaged')).toBe(damaged);
  expect(events.some(event => event.type === 'shieldPopped')).toBe(popped);
  expect(events.some(event => event.type === 'minionDied' || event.type === 'cardDrawn')).toBe(false);
});

test('a damaged trigger kills a different instance of the same card without enabling the draw', () => {
  const unit = definition('volatile', { health: 2, abilities: [{
    trigger: { on: 'damaged' },
    effects: [{ type: 'destroy', target: { type: 'all', filter: {
      kind: 'minion', side: 'friendly', excludeSource: true, damaged: true,
    } } }],
  }] });
  const f = fixture([coil, unit]);
  const target = f.summon(unit.id, 1);
  const other = f.summon(unit.id, 1);
  f.api.damage({ kind: 'hero', player: 0 }, other, 1);
  f.put('unit', 0, 'deck');
  const { state, events } = playFromLegalActions(f, target);

  expect(events.filter(event => event.type === 'minionDied')).toMatchObject([{ instanceId: other.instanceId }]);
  expect(state.players[1].board.map(({ instanceId }) => instanceId)).toEqual([target.instanceId]);
  expect(state.players[0].deck).toHaveLength(1);
});

test('two effect lists sharing the chosen target draw only for the hit that killed it', () => {
  const [ability] = coil.abilities;
  const f = fixture([{ ...coil, abilities: [ability!, ability!] }, definition('one-health', { health: 1 })]);
  const target = f.summon('one-health', 1);
  f.put('unit', 0, 'deck');
  f.put('unit', 0, 'deck');
  const { state, events } = playFromLegalActions(f, target);

  expect(events.filter(event => event.type === 'cardDrawn')).toHaveLength(1);
  expect(state.players[0].deck).toHaveLength(1);
});

test('a random single-minion hit uses the target actually selected by the damage effect', () => {
  const randomCoil = { ...coil, abilities: [{ trigger: { on: 'spell' as const }, effects: [
    { ...hit, target: { type: 'random', count: 1, filter: { kind: 'minion' } } } satisfies Effect,
    drawIfDead,
  ] }] };
  expect(validateCard(randomCoil)).toEqual([]);
  const f = fixture([randomCoil, definition('one-health', { health: 1 })]);
  f.summon('one-health', 1);
  f.summon('one-health', 1);
  f.put('unit', 0, 'deck');
  const { state, events } = f.play(randomCoil.id);

  const damage = events.find(event => event.type === 'minionDamaged');
  const deaths = events.filter(event => event.type === 'minionDied');
  expect(damage).toBeDefined();
  expect(deaths).toMatchObject([{ instanceId: damage?.target.instanceId }]);
  expect(state.players[0].deck).toHaveLength(0);
});

test('a targeted hero power resolves targetDied in its dispatch', () => {
  const power = { ...coil, type: 'heroPower' as const };
  const f = fixture([power, definition('one-health', { health: 1 })]);
  const target = f.summon('one-health', 1);
  f.state.players[0].heroPower = { cardId: power.id, usedThisTurn: false };
  f.put('unit', 0, 'deck');
  const action = legalActions(f.state, f.catalog, 0).find((action) => action.type === 'heroPower'
    && action.target?.instanceId === target.instanceId);
  expect(action).toBeDefined();

  const { events } = f.run(action!);
  expect(events.map(({ type }) => type)).toEqual(['minionDamaged', 'minionDied', 'cardDrawn', 'heroPowerUsed']);
});

test.each(['damaged', 'cardPlayed'] as const)('same-instance death from %s attributes the draw to the hit only', (on) => {
  const unit = definition('self-destructing', { health: 2, abilities: [
    { trigger: on === 'damaged' ? { on } : { on, who: 'enemy' },
      effects: [{ type: 'gainArmor', amount: 1 }, { type: 'destroy', target: 'source' }] },
    { trigger: { on: 'deathrattle' }, effects: [{ type: 'gainArmor', amount: 2 }] },
  ] });
  const f = fixture([coil, unit]);
  const target = f.summon(unit.id, 1);
  const drawnId = f.put('unit', 0, 'deck');
  const { state, events } = playFromLegalActions(f, target);
  const drawEvents = on === 'damaged' ? ['cardDrawn'] : [];

  expect(events.map(({ type }) => type)).toEqual([
    'cardPlayed', 'minionDamaged', 'armorGained', 'minionDied', 'armorGained', ...drawEvents, 'spellResolved',
  ]);
  expect(events[3]).toMatchObject({ player: target.player, instanceId: target.instanceId });
  expect(state.players[0].hand.map(({ instanceId }) => instanceId)).toEqual(on === 'damaged' ? [drawnId] : []);
  expect(state.players[1].hero.armor).toBe(3);
});

test('a lethal deathrattle still allows the conditional draw before matchEnded', () => {
  const unit = definition('lethal-rattle', { health: 1, abilities: [{
    trigger: { on: 'deathrattle' }, effects: [{ type: 'damage', amount: 1, target: 'enemyHero' }],
  }] });
  const f = fixture([coil, unit]);
  const target = f.summon(unit.id, 1);
  const drawnId = f.put('unit', 0, 'deck');
  f.state.players[0].hero.damage = f.state.players[0].hero.maxHealth.base - 1;
  const { state, events } = playFromLegalActions(f, target);

  expect(events.map(({ type }) => type)).toEqual([
    'cardPlayed', 'minionDamaged', 'minionDied', 'heroDamaged', 'cardDrawn', 'spellResolved', 'matchEnded',
  ]);
  expect(state.players[0].hand.map(({ instanceId }) => instanceId)).toEqual([drawnId]);
  expect(state.winner).toBe(1);
});

test.each(['damaged', 'cardPlayed'] as const)('a queued reaction inherits the cause of %s', (on) => {
  const victim = definition('victim', { health: 2, abilities: [
    { trigger: on === 'damaged' ? { on } : { on, who: 'enemy' },
      effects: [{ type: 'damage', amount: 1, target: { type: 'all',
        filter: { kind: 'minion', side: 'friendly', excludeSource: true } } }] },
  ] });
  const relay = definition('relay', { health: 2, abilities: [
    { trigger: { on: 'damaged' }, effects: [{ type: 'destroy', target: { type: 'all',
      filter: { kind: 'minion', side: 'friendly', damaged: true, excludeSource: true } } }] },
  ] });
  const f = fixture([coil, victim, relay]);
  const target = f.summon(victim.id, 1);
  const triggerSource = f.summon(relay.id, 1);
  f.put('unit', 0, 'deck');
  const { state, events } = playFromLegalActions(f, target);
  const drawEvents = on === 'damaged' ? ['cardDrawn'] : [];

  expect(events.map(({ type }) => type)).toEqual([
    'cardPlayed', 'minionDamaged', 'minionDamaged', 'minionDied', ...drawEvents, 'spellResolved',
  ]);
  expect(events[1]).toMatchObject({ target });
  expect(events[2]).toMatchObject({ target: triggerSource });
  expect(events[3]).toMatchObject({ instanceId: target.instanceId });
  expect(state.players[0].deck).toHaveLength(on === 'damaged' ? 0 : 1);
});
