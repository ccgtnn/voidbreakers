import { onScopeDispose, shallowRef, watch } from 'vue';
import type { MatchState, PlayerId } from '../../engine/index';
import type { Settings } from '../../meta/index';
import { createTurnTimer, type TimerReading } from './turnTimer';

type Context = {
  state: MatchState; active: boolean; bot: PlayerId | null;
  settings: Settings['turnTimer'];
  waitingForHandoff?: boolean;
};
type Options = {
  read: () => Context;
  expire: () => void;
  reset: () => void;
  now?: () => number;
};
function humanTimerKey({ state, active, bot, settings }: Context): string | null {
  return active && state.turn > 0 && state.winner === null
    && state.activePlayer !== bot && !state.pendingChoices.some(choice => choice.kind === 'mulligan')
    ? `${state.turn}:${state.activePlayer}:${settings.turnSeconds}:${settings.ropeSeconds}` : null;
}

export function useTurnTimer(options: Options) {
  const now = options.now ?? (() => performance.now());
  const hidden: TimerReading = { remaining: 0, phase: 'hidden', fraction: 0 };
  const reading = shallowRef<TimerReading>(hidden);
  let interval: ReturnType<typeof setInterval> | undefined;
  let timer: ReturnType<typeof createTurnTimer> | undefined;
  let expired = false;
  let enabledForTurn = false;
  function tick() {
    if (!timer) return;
    reading.value = timer.read(now());
    if (reading.value.phase === 'expired' && !expired) {
      expired = true;
      options.expire();
    }
  }
  function reset() {
    clearInterval(interval);
    timer = undefined;
    expired = false;
    reading.value = hidden;
    options.reset();
  }
  const unwatch = watch([
    () => humanTimerKey(options.read()),
    () => options.read().settings.enabled,
    () => options.read().waitingForHandoff,
  ], ([key, enabled, waiting], [previousKey]) => {
    if (key !== previousKey) {
      enabledForTurn = enabled;
      reset();
    } else if (!enabled && enabledForTurn) {
      enabledForTurn = false;
      reset();
    }
    if (key === null || !enabledForTurn || waiting || timer) return;
    const settings = options.read().settings;
    timer = createTurnTimer(settings.turnSeconds, settings.ropeSeconds);
    timer.start(now()); tick(); interval = setInterval(tick, 100);
  }, { immediate: true, flush: 'sync' });
  onScopeDispose(() => { unwatch(); reset(); });
  return reading;
}
