import { expect, test } from 'vitest';
import { createEffectApi, dispatch, getMinionHealth, getStat } from '../../../src/engine/index';
import { definition } from '../catalog';
import { fixture, hero, mine } from './fixture';

test.each(['small', 'unit'] as const)('mine resolves before combat against %s and is consumed once', id => {
  const f = fixture(), attacker = f.summon(id);
  const next = f.play(f.state, 'mine').state;
  const result = f.attack(next, attacker), owner = result.state.players[0];
  expect(owner.secrets).toEqual([]); expect(owner.graveyard.map(c => c.cardId)).toEqual(['mine']);
  expect(result.events.filter(e => e.type === 'secretRevealed')).toHaveLength(1);
  expect(result.events.some(e => e.type === 'spellResolved')).toBe(false);
  expect(result.state.players[1].hero.damage).toBe(2);
  expect(owner.hero.damage).toBe(id === 'small' ? 0 : 3);
  expect(result.events.some(e => e.type === 'attackCompleted')).toBe(id !== 'small');
  if (id === 'unit') expect(getMinionHealth(result.state.players[1].board[0]!)).toBe(3);
});

test('bow gains durability for its owner’s reveal only, with no extra spell-cast counter', () => {
  const f = fixture(), attacker = f.summon('small');
  let current = f.play(f.state, 'bow').state;
  current = f.play(current, 'mine').state;
  current.activePlayer = 1; current = f.play(current, 'bow', 1).state;
  const result = f.attack(current, attacker);
  expect(getStat(result.state.players[0].weapon!.stats.durability)).toBe(3);
  expect(getStat(result.state.players[1].weapon!.stats.durability)).toBe(2);
  expect(result.state.players[0].counters.spellsCastThisMatch).toBe(1);
});

test('secret damage reads current spellDamage and multiplier when revealed, not when set', () => {
  const f = fixture(), attacker = f.summon('unit');
  let current = f.play(f.state, 'mine').state;
  const api = createEffectApi(current, f.catalog, []); api.summon(0, 'bonus'); api.summon(0, 'double');
  // Playing an ordinary action refreshes the newly introduced auras before the attack.
  f.spell('noop', []); current = f.play(current, 'noop').state;
  const result = f.attack(current, attacker);
  expect(result.state.players[1].hero.damage).toBe(6);
  expect(result.state.players[1].board).toEqual([]);
});

test('own-turn matching events do not reveal a secret; enemy-turn events do', () => {
  const f = fixture();
  f.catalog.set('reactive', definition('reactive', { type: 'spell', cost: 0,
    secret: { trigger: { on: 'damaged', who: 'friendly', targetKind: 'hero' }, effects: [{ type: 'gainArmor', amount: 3 }] } }));
  f.spell('self-hit', [{ type: 'damage', target: 'friendlyHero', amount: 1 }]);
  f.spell('enemy-hit', [{ type: 'damage', target: 'enemyHero', amount: 1 }]);
  const next = f.play(f.play(f.state, 'reactive').state, 'self-hit').state;
  expect(next.players[0].secrets).toHaveLength(1); expect(next.players[0].hero.armor).toBe(0);
  next.activePlayer = 1;
  const result = f.play(next, 'enemy-hit', 1);
  expect(result.state.players[0].secrets).toEqual([]); expect(result.state.players[0].hero.armor).toBe(3);
});

test('multiple matching secrets reveal in play order even when hand instance order is reversed', () => {
  const f = fixture(), attacker = f.summon('small');
  f.catalog.set('other', definition('other', { type: 'spell', cost: 0, secret: mine }));
  const first = f.put('mine'), second = f.put('other');
  // The older instance is played last. Both targetless effects still resolve if the attacker dies.
  const a = dispatch(f.state, { type: 'playCard', player: 0, instanceId: second }, f.catalog);
  expect(a.error).toBeUndefined();
  const b = dispatch(a.state, { type: 'playCard', player: 0, instanceId: first }, f.catalog);
  expect(b.error).toBeUndefined();
  const result = f.attack(b.state, attacker);
  expect(result.events.filter(e => e.type === 'secretRevealed').map(e => e.card.instanceId)).toEqual([second, first]);
  expect(result.state.players[1].hero.damage).toBe(4);
  expect(result.state.players[0].hero.damage).toBe(0);
});

test('the common trigger budget does not consume a secret whose ability cannot run', () => {
  const f = fixture(), attacker = f.summon('unit');
  f.catalog.set('mine', { ...f.catalog.get('mine')!, secret: { ...mine,
    trigger: { on: 'damaged', who: 'friendly', targetKind: 'hero' } } });
  const next = f.play(f.state, 'mine').state;
  const api = createEffectApi(next, f.catalog, []);
  for (let n = 0; n < 200; n++) api.addTrigger({ kind: 'player', player: 1 },
    { trigger: { on: 'damaged', who: 'enemy', targetKind: 'hero' }, effects: [{ type: 'gainArmor', amount: 1 }] }, false, hero(1));
  const result = f.attack(next, attacker);
  expect(result.events.filter(e => e.type === 'triggerLimitReached')).toHaveLength(1);
  expect(result.events.some(e => e.type === 'secretRevealed')).toBe(false);
  expect(result.state.players[0].secrets).toHaveLength(1);
});

test('damage spells and an attack on a minion do not trigger the hero-attack secret', () => {
  const f = fixture(), attacker = f.summon('unit'), defender = f.summon('unit', 0);
  let current = f.play(f.state, 'mine').state;
  f.spell('hit', [{ type: 'damage', target: 'enemyHero', amount: 1 }]);
  current.activePlayer = 1;
  current = f.play(current, 'hit', 1).state;
  expect(current.players[0].secrets).toHaveLength(1);
  const result = dispatch(current, { type: 'attack', player: 1, attacker, defender }, f.catalog);
  expect(result.error).toBeUndefined(); expect(result.state.players[0].secrets).toHaveLength(1);
  expect(result.events.some(e => e.type === 'secretRevealed')).toBe(false);
});

test('a second attack cannot fire the same secret again', () => {
  const f = fixture();
  f.catalog.set('wind', definition('wind', { attack: 2, health: 5, keywords: ['windfury'] }));
  const attacker = f.summon('wind');
  const first = f.attack(f.play(f.state, 'mine').state, attacker);
  const second = f.attack(first.state, attacker);
  expect(second.events.some(e => e.type === 'secretRevealed')).toBe(false);
  expect(second.state.players[1].hero.damage).toBe(2);
  expect(second.state.players[0].hero.damage).toBe(4);
});

test('shield absorption and deathrattles use the ordinary damage/death pipeline before combat resumes', () => {
  const f = fixture();
  f.catalog.set('shield', definition('shield', { attack: 2, health: 2, keywords: ['divineShield'] }));
  const attacker = f.summon('shield');
  const result = f.attack(f.play(f.state, 'mine').state, attacker);
  expect(result.state.players[0].hero.damage).toBe(2);
  expect(result.events.filter(e => e.type === 'shieldPopped')).toHaveLength(1);
  const g = fixture();
  g.catalog.set('lethal-rattle', definition('lethal-rattle', { health: 2, abilities: [
    { trigger: { on: 'deathrattle' }, effects: [{ type: 'damage', target: 'enemyHero', amount: 30 }] },
  ] }));
  const from = g.summon('lethal-rattle');
  const dead = g.attack(g.play(g.state, 'mine').state, from);
  expect(dead.state.winner).toBe(1);
  expect(dead.events.some(e => e.type === 'attackCompleted')).toBe(false);
  expect(dead.events.filter(e => e.type === 'matchEnded')).toHaveLength(1);
});

test('mine precedes pre-attack weapon healing, which can save a mortally wounded attacking hero', () => {
  const f = fixture();
  f.catalog.set('healing-weapon', definition('healing-weapon', { type: 'weapon', attack: 4, durability: 2,
    abilities: [{ trigger: { on: 'beforeAttack' }, effects: [{ type: 'heal', target: 'friendlyHero', amount: 2 }] }] }));
  let current = f.play(f.state, 'mine').state;
  current.activePlayer = 1; current = f.play(current, 'healing-weapon', 1).state;
  current.players[1].hero.damage = 29;
  const result = f.attack(current, hero(1));
  expect(result.state.winner).toBeNull();
  expect(result.state.players[1].hero.damage).toBe(29);
  expect(result.state.players[0].hero.damage).toBe(4);
  const damage = result.events.findIndex(e => e.type === 'heroDamaged' && e.player === 1);
  const heal = result.events.findIndex(e => e.type === 'healed');
  expect(damage).toBeGreaterThan(-1); expect(heal).toBeGreaterThan(damage);
});

test('a weapon removed by the secret cannot execute its stale pre-attack ability', () => {
  const f = fixture();
  f.catalog.set('disarm', definition('disarm', { type: 'spell', cost: 0,
    secret: { ...mine, effects: [{ type: 'destroyWeapon', side: 'enemy' }] } }));
  f.catalog.set('healing-weapon', definition('healing-weapon', { type: 'weapon', attack: 4, durability: 2,
    abilities: [{ trigger: { on: 'beforeAttack' }, effects: [{ type: 'heal', target: 'friendlyHero', amount: 2 }] }] }));
  let current = f.play(f.state, 'disarm').state;
  current.activePlayer = 1; current = f.play(current, 'healing-weapon', 1).state;
  current.players[1].hero.damage = 10;
  const result = f.attack(current, hero(1));
  expect(result.state.players[1].weapon).toBeNull();
  expect(result.state.players[1].hero.damage).toBe(10);
  expect(result.events.some(e => e.type === 'healed')).toBe(false);
});
