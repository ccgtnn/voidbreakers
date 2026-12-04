import { expect, test, vi } from 'vitest';
import { runEffects } from '../../src/effects/index';
import type { EffectContext, EntityRef } from '../../src/effects/index';
import { context, enemy, FakeApi, source } from './fake';

test.each(['chosenTarget', 'eventTarget', 'source'] as const)(
  'targetMatches follows current %s for identity and status without rewriting history', field => {
    const api = new FakeApi();
    const current: EntityRef = { ...enemy, player: 0 };
    api.entities = [{ ref: current, statuses: ['frozen'] }];
    const hasStatus = vi.spyOn(api, 'hasStatus');
    const ctx: EffectContext = context(api, { [field]: enemy });
    ctx.api = Object.assign(api, { currentRef: () => current });
    const historical = structuredClone(ctx[field]);
    runEffects([{ type: 'if', condition: { type: 'targetMatches',
      filter: { kind: 'minion', side: 'friendly', status: 'frozen' } },
    then: [{ type: 'gainArmor', amount: 4 }], else: [{ type: 'gainArmor', amount: 9 }] }], ctx);
    expect(api.writes()).toEqual([['gainArmor', 0, 4]]);
    expect(hasStatus).toHaveBeenCalledWith(current, 'frozen');
    expect(ctx[field]).toEqual(historical);
  },
);

test('targetMatches retains its existing behavior without an optional currentRef', () => {
  const api = new FakeApi();
  runEffects([{ type: 'if', condition: { type: 'targetMatches',
    filter: { kind: 'minion', side: 'friendly' } },
  then: [{ type: 'gainArmor', amount: 4 }] }], context(api, { chosenTarget: source }));
  expect(api.writes()).toEqual([['gainArmor', 0, 4]]);
});
