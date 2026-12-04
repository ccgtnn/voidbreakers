import { expect, it } from 'vitest';
import { createEffectApi, type MatchEvent } from '../../src/engine/index';
import { catalog } from '../../src/ui/game/catalog';
import { entranceKind, spellElement, PERSONAL_ENTRANCES, SPELL_ELEMENTS } from '../../src/ui/game/vfx';
import { buildAnimationQueue } from '../../src/ui/game/animationQueue';
import { heroPresentation } from '../../src/ui/game/mechanicView';
import { click, highlights, idle } from '../../src/ui/game/interaction';
import { play, ready, summon } from './animationFixture';

it('selects entrance by rarity, leaving the personal override registry empty', () => {
  expect(PERSONAL_ENTRANCES).toEqual({});
  for (const card of catalog.values()) {
    expect(entranceKind(card)).toBe(card.rarity === 'legendary' ? 'legendary' : 'default');
  }
});
it('class defaults apply to unknown spells and every current spell has an explicit element', () => {
  for (const [className, element] of [['mage', 'arcane'], ['warrior', 'physical'], ['neutral', 'arcane']] as const) {
    expect(spellElement({ id: 'future-spell', class: className })).toBe(element);
  }
  expect(Object.keys(SPELL_ELEMENTS).sort()).toEqual([...catalog.values()].filter(c => c.type === 'spell').map(c => c.id).sort());
  for (const id of ['mage-02', 'mage-06', 'mage-07', 'mage-10', 'mage-11', 'mage-14']) expect(SPELL_ELEMENTS[id]).toBe('frost');
  for (const id of ['warrior-01', 'warrior-02', 'warrior-06', 'warrior-08']) expect(SPELL_ELEMENTS[id]).toBe('armor');
  for (const id of ['warrior-03', 'warrior-05', 'warrior-12']) expect(SPELL_ELEMENTS[id]).toBe('physical');
  for (const id of ['mage-01', 'mage-03', 'mage-08', 'mage-09', 'mage-13', 'coin']) expect(SPELL_ELEMENTS[id]).toBe('arcane');
});
it.each([[2, 5, 0, 3], [5, 3, 2, 0], [3, 3, 0, 0]])('splits armor %i hit by %i into gray impact and health damage', (armor, damage, remaining, health) => {
  const state = ready(), events: MatchEvent[] = [];
  state.players[1].hero.armor = armor;
  const before = structuredClone(state);
  createEffectApi(state, catalog, events).damage({ kind: 'hero', player: 0 }, { kind: 'hero', player: 1 }, damage);
  const queue = buildAnimationQueue(events, false, { before, after: state });
  expect(queue.map(s => [s.kind, s.duration])).toEqual(health ? [['armorHit', 300], ['impact', 500]] : [['armorHit', 300]]);
  const hit = queue[0]!.items[0]!;
  expect(hit).toMatchObject({ kind: 'armorHit', amount: Math.min(armor, damage), remaining, shattered: remaining === 0 });
  if (health) expect(queue[1]!.items[0]!.event).toMatchObject({ type: 'heroDamaged', amount: health });
  expect(heroPresentation(before.players[1], 1, state.players[1], [], [hit]).armor).toBe(armor);
  expect(heroPresentation(before.players[1], 1, state.players[1], [hit], []).armor).toBe(remaining);
  expect(events[0]).toMatchObject({ amount: damage });
});
it('secondary and middle buttons never select a card or open its position mode', () => {
  const action = { type: 'playCard' as const, player: 0 as const, instanceId: 8, position: 0 };
  const actions = [action, { ...action, position: 1 }];
  for (const button of [1, 2]) {
    const result = click(idle, { kind: 'card', instanceId: 8 }, actions, button);
    expect(result.selection).toBe(idle);
    expect(result.action).toBeUndefined();
    expect(highlights(result.selection, actions).positions).toEqual([]);
  }
  const selected = click(idle, { kind: 'card', instanceId: 8 }, actions).selection;
  expect(highlights(selected, actions).positions).toEqual([0, 1]);
  expect(click(selected, { kind: 'position', position: 0 }, actions, 2)).toEqual({ selection: selected });
});
it('shows a real spell before its elemental projectile and consequences', () => {
  const state = ready(), target = summon(state, 1, 'neutral-18');
  const result = play(state, 'mage-06', { target });
  const queue = buildAnimationQueue(result.events, false, { before: state, after: result.state, viewer: 0, bot: 1 });
  expect(queue.map(s => s.kind)).toEqual(['castShow', 'projectile', 'impact', 'freeze']);
  expect(queue[0]).toMatchObject({ duration: 400, items: [{ kind: 'castShow', large: false, element: 'frost' }] });
  expect(queue[1]!.items[0]).toMatchObject({ kind: 'projectile', element: 'frost' });
  const enemy = buildAnimationQueue(result.events, false, { viewer: 1, bot: 0 });
  expect(enemy[0]!.items[0]).toMatchObject({ kind: 'castShow', large: true });
});
it('shows the enemy minion before landing, preserves own drop point, and keeps effect tokens ordinary', () => {
  const state = ready(), result = play(state, 'neutral-01');
  const id = result.state.players[0].board[0]!.instanceId;
  const origin = { instanceId: id, x: 620, y: 570 };
  const own = buildAnimationQueue(result.events, false, { viewer: 0, origin });
  expect(own.map(s => [s.kind, s.duration])).toEqual([['summon', 450]]);
  expect(own[0]!.items[0]).toMatchObject({ kind: 'summon', played: true, origin, entrance: 'default' });
  expect(buildAnimationQueue(result.events, false, { viewer: 1, bot: 0 }).map(s => [s.kind, s.duration]))
    .toEqual([['castShow', 1320], ['summon', 450]]);
  const legendary = [...catalog.values()].find(c => c.type === 'minion' && c.rarity === 'legendary')!;
  expect(buildAnimationQueue(play(ready(), legendary.id).events).find(s => s.kind === 'summon')?.duration).toBe(700);
  const events: MatchEvent[] = [];
  createEffectApi(ready(), catalog, events).summon(0, 'neutral-01');
  expect(buildAnimationQueue(events).map(s => [s.kind, s.duration])).toEqual([['summon', 300]]);
});
