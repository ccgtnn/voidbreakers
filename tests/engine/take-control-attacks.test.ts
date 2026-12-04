import { expect, test } from 'vitest';
import type { KeywordName } from '../../src/effects/index';
import { dispatch, legalActions } from '../../src/engine/index';
import { fixture, hero, take } from './take-control-fixture';
import { definition } from './catalog';

test.each([
  { words: [], minion: false, hero: false },
  { words: ['charge'], minion: true, hero: true },
  { words: ['rush'], minion: true, hero: false },
  { words: ['windfury'], minion: false, hero: false },
] satisfies { words: KeywordName[]; minion: boolean; hero: boolean }[])('control exhaustion honors $words', ({ words, minion, hero: canHero }) => {
  const f = fixture(); const target = f.summon(1); f.state.players[1].board[0]!.keywords.push(...words);
  const defender = f.summon(1); const result = f.play(target); expect(result.error).toBeUndefined();
  const attacker = { ...target, player: 0 as const };
  const attack = { type: 'attack', player: 0, attacker, defender } as const;
  expect(legalActions(result.state, f.catalog, 0).some(a => a.type === 'attack' && a.attacker.instanceId === target.instanceId && a.defender.kind === 'minion')).toBe(minion);
  expect(dispatch(result.state, attack, f.catalog).error === undefined).toBe(minion);
  expect(dispatch(result.state, { ...attack, defender: hero(1) }, f.catalog).error === undefined).toBe(canHero);
  const stale = dispatch(result.state, { type: 'attack', player: 1, attacker: target, defender: hero(0) }, f.catalog);
  expect(stale.error).toBeDefined();
});
test.each([false, true])('same-turn repeated capture preserves spent attacks, Windfury=%s', windfury => {
  const f = fixture(); const target = f.summon(1);
  f.state.players[1].board[0]!.keywords.push('charge', 'lifesteal', ...(windfury ? ['windfury' as const] : []));
  f.state.players[1].board[0]!.attacksThisTurn = 1; // old inactive owner's previous turn: fresh for the capturer
  f.state.players[0].hero.damage = 5;
  f.api.addTrigger(hero(1), { trigger: { on: 'damaged', who: 'source' }, effects: [
    { type: 'takeControl', target: { type: 'all', filter: { kind: 'minion', side: 'enemy' } } },
  ] }, true, hero(1));
  const stolen = f.play(target), attacker = { ...target, player: 0 as const };
  expect(stolen.state.players[0].board[0]!.attacksThisTurn).toBe(0);
  const first = dispatch(stolen.state, { type: 'attack', player: 0, attacker, defender: hero(1) }, f.catalog);
  expect(first.error).toBeUndefined(); expect(first.state.players[0].hero.damage).toBe(3);
  expect(first.state.players[1].board[0]!.attacksThisTurn).toBe(1);
  f.catalog.set('free-control', definition('free-control', { type: 'spell', cost: 0,
    abilities: [{ trigger: { on: 'spell' }, effects: [take] }] }));
  const again = f.play(target, 0, first.state, 'free-control');
  expect(again.error).toBeUndefined(); expect(again.state.players[0].board[0]!.attacksThisTurn).toBe(1);
  const next = dispatch(again.state, { type: 'attack', player: 0, attacker, defender: hero(1) }, f.catalog);
  expect(next.error === undefined).toBe(windfury);
  if (windfury) expect(dispatch(next.state, { type: 'attack', player: 0, attacker, defender: hero(1) }, f.catalog).error).toBeDefined();
});
test.each([false, true])('frozen transfer blocks attacks and Charge=%s controls thaw readiness', charge => {
  const f = fixture(); const target = f.summon(1);
  if (charge) f.state.players[1].board[0]!.keywords.push('charge');
  f.api.addStatus(target, 'frozen', 'permanent', hero(1));
  const result = f.play(target);
  expect(dispatch(result.state, { type: 'attack', player: 0, attacker: { ...target, player: 0 }, defender: hero(1) }, f.catalog).error).toBeDefined();
  const end = dispatch(result.state, { type: 'endTurn', player: 0 }, f.catalog);
  expect(end.state.players[0].board[0]!.statuses.some(entry => entry.status === 'frozen')).toBe(!charge);
});
test('ordinary controlled minion becomes ready on the next own turn', () => {
  const f = fixture(); const target = f.summon(1); const result = f.play(target);
  const a = dispatch(result.state, { type: 'endTurn', player: 0 }, f.catalog);
  const b = dispatch(a.state, { type: 'endTurn', player: 1 }, f.catalog);
  expect(dispatch(b.state, { type: 'attack', player: 0, attacker: { ...target, player: 0 }, defender: hero(1) }, f.catalog).error).toBeUndefined();
});
