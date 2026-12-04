import { vi } from 'vitest';
import * as ai from '../../src/ai/index';
import { createCardInstance, type Action, type PlayerId } from '../../src/engine/index';
import { createBotRunner, type BotActResult } from '../../src/ui/game/botRunner';
import { catalog } from '../../src/ui/game/catalog';
import { ready } from './animationFixture';

export function botPauseFixture() {
  let state = ready(), bot: PlayerId | null = 0, animating = false;
  const card = createCardInstance(state.nextInstanceId++, 'neutral-01');
  state.players[0].hand = [card];
  const action: Action = { type: 'playCard', player: 0, instanceId: card.instanceId };
  const choose = vi.spyOn(ai, 'chooseAction').mockReturnValue(action);
  const send = vi.fn<(action: Action) => BotActResult>(() => { bot = null; return 'applied'; });
  const onIntent = vi.fn(), failed = vi.fn(), skip = vi.fn();
  const runner = createBotRunner({ read: () => ({ state, bot }), catalog, act: send,
    error: () => 'rejected', isAnimating: () => animating, onIntent, onFailure: failed, skipAnimations: skip });
  return { runner, choose, send, action, onIntent, failed, skip,
    animate: (value: boolean) => { animating = value; },
    replace: () => { state = structuredClone(state); },
    side: (value: PlayerId | null) => { bot = value; },
    mulligan: () => { state.pendingChoices = [{ kind: 'mulligan', player: 0 }]; },
    end: () => { state = { ...state, winner: 1 }; } };
}
