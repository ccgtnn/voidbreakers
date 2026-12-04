import { expect, test } from 'vitest';
import { describeEffects } from '../../src/effects/index';

test('priest discovery and attack upper bound render data without card-specific text', () => {
  expect(describeEffects([{ type: 'discover', pool: { class: 'priest', cardType: 'spell' } }]))
    .toBe('Раскопайте заклинание жреца.');
  expect(describeEffects([{ type: 'destroy', target: { type: 'chosen',
    filter: { kind: 'minion', side: 'enemy', not: { attackAtLeast: 4 } } } }]))
    .toBe('Уничтожьте вражеское существо с атакой 3 или меньше.');
});

test('compound negation retains its whole exclusion instead of becoming a simple attack limit', () => {
  expect(describeEffects([{ type: 'destroy', target: { type: 'chosen',
    filter: { kind: 'minion', not: { kind: 'minion', attackAtLeast: 4, side: 'enemy' } } } }]))
    .toBe('Уничтожьте существо (кроме: [вражеское существо с атакой 4 или больше]).');
});

test('fractional thresholds retain their explicit exclusion', () => {
  expect(describeEffects([{ type: 'destroy', target: { type: 'chosen',
    filter: { kind: 'minion', not: { attackAtLeast: 3.5 } } } }]))
    .toBe('Уничтожьте существо (кроме: [персонажа с атакой 3.5 или больше]).');
});
