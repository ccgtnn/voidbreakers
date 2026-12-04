import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { expect, test } from 'vitest';
import { createCatalog } from '../../src/content/index';
import { describeCard } from '../../src/effects/index';
import CardView from '../../src/ui/components/CardView.vue';
import MinionToken from '../../src/ui/components/MinionToken.vue';


const catalog = createCatalog();
const showcaseHand = ['warrior-01', 'warrior-09', 'warrior-11', 'warrior-15',
  'mage-06', 'mage-15', 'neutral-18'].map(id => catalog.get(id)!);
test('cards render real names, descriptions and type-specific badges', async () => {
  for (const card of showcaseHand) {
    const html = await renderToString(createSSRApp(CardView, { card }));
    expect(html).toContain(card.name);
    const description = describeCard(card, (id) => catalog.get(id));
    expect(description).not.toBe('');
    expect(html).toContain(description);
    expect(html).toContain('badge-cost');
    expect(html.includes('badge-attack')).toBe(card.type !== 'spell');
    expect(html.includes('badge-health')).toBe(card.type === 'minion');
    expect(html.includes('badge-durability')).toBe(card.type === 'weapon');
    expect(html.includes('legendary-crown')).toBe(card.rarity === 'legendary');
  }
});

test('coin renders neutral styling, its art and externally supplied cost color', async () => {
  const card = catalog.get('coin')!;
  const html = await renderToString(createSSRApp(CardView, { card, cost: card.cost + 1 }));
  expect(html).not.toContain('art-fallback');
  expect(html).toContain('class-neutral');
  expect(html).toContain(`src="${import.meta.env.BASE_URL}art/coin/coin.webp"`);
  expect(html).toContain('badge-cost stat-decreased');
});

test.each(['common', 'rare', 'epic', 'legendary'] as const)(
  'CardView renders a stone for %s rarity', async (rarity) => {
    const card = { ...showcaseHand[0]!, rarity };
    const html = await renderToString(createSSRApp(CardView, { card }));
    expect(html).toContain(`class="card-rarity-gem" data-rarity="${rarity}"`);
    expect(html.includes('legendary-crown')).toBe(rarity === 'legendary');
  },
);

test.each(['coin', 'power-kael'])('CardView skips the rarity stone for %s', async (id) => {
  const html = await renderToString(createSSRApp(CardView, { card: catalog.get(id)! }));
  expect(html).not.toContain('card-rarity-gem');
  expect(html).not.toContain('data-rarity');
});

test.each(['paladin', 'hunter'])('cards and tokens render the %s class color', async (cardClass) => {
  const card = { ...showcaseHand[0]!, class: cardClass };
  for (const component of [CardView, MinionToken]) {
    const html = await renderToString(createSSRApp(component, { card }));
    expect(html).toContain(`class-${cardClass}`);
  }
});

test('all minion states coexist, keep badges visible and override damaged health color', async () => {
  const card = catalog.get('warrior-15')!;
  const html = await renderToString(createSSRApp(MinionToken, {
    card, taunt: true, divineShield: true, frozen: true, stealth: true,
    canAttack: true, legendary: true, damaged: true,
    attack: (card.attack ?? 0) + 1, health: (card.health ?? 0) + 1,
  }));
  for (const layer of ['token-bastion', 'token-shield', 'token-ice', 'token-smoke', 'token-ready', 'legendary-crown']) {
    expect(html).toContain(layer);
  }
  expect(html).toContain('is-stealthed');
  expect(html).toContain('badge-attack stat-increased');
  expect(html).toContain('badge-health stat-decreased');
  expect(html).not.toContain('badge-cost');
});

test.each([1, 2, 3])('CardView renders data-driven Overload (%i)', async (overload) => {
  const card = { ...catalog.get('mage-06')!, overload };
  const html = await renderToString(createSSRApp(CardView, { card }));
  expect(html).toContain(`Перегрузка: (${overload}).`);
  expect(html).toContain(describeCard(card, id => catalog.get(id)));
});
