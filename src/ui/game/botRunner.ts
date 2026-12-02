import { ANIMATION_MS } from './animationQueue';
import { chooseAction } from '../../ai/index';
import { legalActions, type Action, type CardCatalog, type MatchState,
  type PlayerId } from '../../engine/index';

export function needsBot(state: MatchState, bot: PlayerId | null): boolean {
  if (bot === null || state.winner !== null) return false;
  const choice = state.pendingChoices[0];
  return choice ? choice.player === bot : state.activePlayer === bot;
}

type Snapshot = { state: MatchState; bot: PlayerId | null };
type RunnerOptions = {
  read: () => Snapshot;
  catalog: CardCatalog;
  act: (action: Action) => boolean;
  error: () => string | undefined;
  animationDelay?: () => number;
  onFailure?: () => void;
};

// Owns scheduling only; all match decisions and transitions use public APIs.
export function createBotRunner(options: RunnerOptions) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let executing = false;
  let generation = 0;
  let turn = -1;
  let count = 0;
  let ending = false;
  let failed = false;

  function stop() {
    clearTimeout(timer);
    timer = undefined;
    generation++;
    turn = -1;
    count = 0;
    ending = false;
    failed = false;
  }

  function fail() {
    stop();
    failed = true;
    console.error('Bot stopped: fallback action unavailable or rejected');
    options.onFailure?.();
  }

  function send(action: Action): boolean {
    const ok = options.act(action);
    if (!ok) console.error('Bot action failed', action, options.error());
    return ok;
  }

  function endTurn(state: MatchState, bot: PlayerId): boolean {
    // The engine requires resolving a pending choice before endTurn is legal.
    const pending = state.pendingChoices[0];
    if (pending?.player === bot) {
      const action = legalActions(state, options.catalog, bot)[0];
      return action ? send(action) : false;
    }
    return send({ type: 'endTurn', player: bot });
  }

  function finishTurn(state: MatchState, bot: PlayerId) {
    try { if (endTurn(state, bot)) return; }
    catch (error) { console.error('Bot fallback failed', error); }
    fail();
  }

  function step() {
    timer = undefined;
    const { state, bot } = options.read();
    if (bot === null || !needsBot(state, bot)) return;
    const remaining = options.animationDelay?.() ?? 0;
    if (remaining > 0) { timer = setTimeout(step, remaining); return; }
    const version = generation;
    executing = true;
    try {
      if (state.turn !== turn) { turn = state.turn; count = 0; ending = false; }
      if (ending || count >= 40) {
        ending = true;
        finishTurn(state, bot);
      } else {
        count++;
        const action = chooseAction(state, options.catalog, bot, { seed: state.turn });
        if (!send(action)) {
          ending = true;
          finishTurn(options.read().state, bot);
        }
      }
    } catch (error) {
      console.error('Bot decision failed', error);
      ending = true;
      finishTurn(options.read().state, bot);
    } finally {
      executing = false;
    }
    if (version === generation) update();
  }

  function update() {
    if (executing || failed) return;
    const { state, bot } = options.read();
    if (!needsBot(state, bot)) {
      clearTimeout(timer);
      timer = undefined;
      return;
    }
    if (timer !== undefined) return;
    if (state.pendingChoices[0]?.kind === 'mulligan' && count === 0) step();
    else timer = setTimeout(step, Math.max(ANIMATION_MS.botPause, options.animationDelay?.() ?? 0));
  }

  return { update, stop };
}
