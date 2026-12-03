import { match, mode, botPlayer, botFailure, botBusy, animationBusy, actOnTimeout } from './store';
import { catalog } from './catalog';
import { playerSettings } from './playerSettings';
import { turnExpired } from './turnTimerState';
import { createTurnTimeout } from './turnTimeout';
import { useTurnTimer } from './useTurnTimer';

export function useBattleTimer(cancelSelection: () => void) {
  let timeout: ReturnType<typeof createTurnTimeout> | undefined;
  return useTurnTimer({
    read: () => ({ state: match.value, active: mode.value !== null && !botFailure.value,
      bot: botPlayer.value, settings: playerSettings.settings.value.turnTimer }),
    reset: () => { timeout?.stop(); timeout = undefined; turnExpired.value = false; },
    expire: () => {
      const state = match.value;
      turnExpired.value = true;
      timeout = createTurnTimeout({
        read: () => match.value, catalog, isAnimating: () => animationBusy.value || botBusy.value,
        isCurrent: () => mode.value !== null && !botFailure.value && match.value.winner === null
          && match.value.turn === state.turn && match.value.activePlayer === state.activePlayer,
        cancelSelection, act: actOnTimeout, random: Math.random,
      });
      timeout.start();
    },
  });
}
