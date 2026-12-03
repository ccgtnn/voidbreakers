import { expect, test } from 'vitest';
import { createEffectApi, dispatch, getStat, hasProperty, legalActions } from '../../src/engine/index';
import { cloneState } from '../../src/engine/clone';
import { refreshAuras } from '../../src/engine/auras/index';
import { cards, cast, fixture, hero } from './tribes-fixture';

test('tribe aura buffs other friendly Beasts, never self, Mechs or enemies', () => {
  const f = fixture();
  const source = f.summon('banner'), beast = f.summon(), mech = f.summon('mech'), enemy = f.summon('beast', 1);
  expect([source, beast, mech, enemy].map(({ unit }) => getStat(unit.stats.attack))).toEqual([3, 4, 3, 3]);
});

test.each([false, true])('countAtLeast selects a single damage branch (Beast: %s)', (beast) => {
  const f = fixture();
  if (beast) f.summon();
  f.summon('mech');
  const result = cast(f.state, 'shot', hero());
  expect(result.state.players[1].hero.damage).toBe(beast ? 5 : 3);
  expect(result.events.filter(event => event.type === 'heroDamaged')).toHaveLength(1);
});

test.each([false, true])('conditional shot consumes only shield (Beast: %s)', beast => {
  const f = fixture();
  if (beast) f.summon();
  const target = f.summon('mech', 1);
  const shielded = cast(f.state, 'shield', target.ref).state;
  const result = cast(shielded, 'shot', target.ref);
  expect(result.state.players[1].board[0]!.damage).toBe(0);
  expect(hasProperty(result.state.players[1].board[0]!, 'divineShield')).toBe(false);
  expect(result.events.filter(event => event.type === 'shieldPopped')).toHaveLength(1);
});

test('granted taunt changes legal attacks; silence removes it and intrinsic keywords', () => {
  const f = fixture();
  const attacker = f.summon(); attacker.unit.summonedOnTurn = 0;
  const defender = f.summon('mech', 1);
  const attack = { type: 'attack' as const, player: 0 as const, attacker: attacker.ref, defender: hero() };
  expect(legalActions(f.state, cards, 0)).toContainEqual(attack);
  const taunted = cast(f.state, 'taunt', defender.ref).state;
  expect(legalActions(taunted, cards, 0)).not.toContainEqual(attack);
  expect(dispatch(taunted, attack, cards).error).toBeDefined();
  taunted.players[1].board[0]!.keywords.push('windfury');
  const silenced = cast(taunted, 'silence', defender.ref).state;
  expect(hasProperty(silenced.players[1].board[0]!, 'taunt')).toBe(false);
  expect(hasProperty(silenced.players[1].board[0]!, 'windfury')).toBe(false);
  expect(legalActions(silenced, cards, 0)).toContainEqual(attack);
});

test('effect shield absorbs exactly one hit', () => {
  const f = fixture(), target = f.summon();
  const state = cast(f.state, 'shield', target.ref).state;
  const api = createEffectApi(state, cards, []);
  api.damage(hero(1), target.ref, 3);
  expect(state.players[0].board[0]!.damage).toBe(0);
  api.damage(hero(1), target.ref, 3);
  expect(state.players[0].board[0]!.damage).toBe(3);
});

test('thisTurn keyword expires at the current turn boundary', () => {
  const f = fixture(), target = f.summon();
  const granted = cast(f.state, 'charge', target.ref).state;
  expect(hasProperty(granted.players[0].board[0]!, 'charge')).toBe(true);
  const result = dispatch(granted, { type: 'endTurn', player: 0 }, cards);
  expect(result.error).toBeUndefined();
  expect(hasProperty(result.state.players[0].board[0]!, 'charge')).toBe(false);
});

test.each(['kill', 'silence'])('charge aura enables new Beast; %s source removes charge', id => {
  const f = fixture(), source = f.summon('charger'), beast = f.summon(), mech = f.summon('mech');
  const attack = { type: 'attack' as const, player: 0 as const, attacker: beast.ref, defender: hero() };
  expect(legalActions(f.state, cards, 0)).toContainEqual(attack);
  expect(legalActions(f.state, cards, 0)).not.toContainEqual({ ...attack, attacker: mech.ref });
  expect(dispatch(f.state, attack, cards).error).toBeUndefined();
  const result = cast(f.state, id, source.ref);
  expect(legalActions(result.state, cards, 0)).not.toContainEqual(attack);
  expect(dispatch(result.state, attack, cards).error).toBeDefined();
});

test('scavenger reacts to friendly Beast death, not Mech or enemy Beast', () => {
  const f = fixture(), scavenger = f.summon('scavenger');
  const mech = f.summon('mech'), enemy = f.summon('beast', 1), beast = f.summon();
  let state = cast(f.state, 'kill', mech.ref).state;
  state = cast(state, 'kill', enemy.ref).state;
  expect(getStat(state.players[0].board[0]!.stats.attack)).toBe(3);
  state = cast(state, 'kill', beast.ref).state;
  const unit = state.players[0].board.find(unit => unit.instanceId === scavenger.unit.instanceId)!;
  expect([getStat(unit.stats.attack), getStat(unit.stats.health)]).toEqual([5, 6]);
});

test('clone independently copies aura/granted keyword records and expiry/source data', () => {
  const f = fixture(); f.summon('charger'); const beast = f.summon();
  f.api.addKeyword(beast.ref, 'taunt', { turns: 2 }, hero(0));
  const copy = cloneState(f.state), unit = copy.players[0].board[1]!;
  expect(copy).toEqual(f.state);
  unit.auraKeywords![0]!.consumed = true;
  unit.grantedKeywords![0]!.source.player = 1;
  (unit.grantedKeywords![0]!.duration as { turns: number }).turns = 99;
  expect(beast.unit.auraKeywords![0]!.consumed).toBeUndefined();
  expect(beast.unit.grantedKeywords![0]!.source.player).toBe(0);
  expect(beast.unit.grantedKeywords![0]!.duration).toEqual({ turns: 2 });
});

test('consumed aura shield stays consumed across refreshes and returns for a new source', () => {
  const f = fixture(); const source = f.summon('shield-aura'), beast = f.summon();
  f.api.damage(hero(), beast.ref, 3);
  refreshAuras(f.state, cards);
  expect(hasProperty(beast.unit, 'divineShield')).toBe(false);
  f.api.damage(hero(), beast.ref, 3);
  expect(beast.unit.damage).toBe(3);
  const state = cast(f.state, 'kill', source.ref).state;
  createEffectApi(state, cards, []).summon(0, 'shield-aura');
  refreshAuras(state, cards);
  expect(hasProperty(state.players[0].board[0]!, 'divineShield')).toBe(true);
});
