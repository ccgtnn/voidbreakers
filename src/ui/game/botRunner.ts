import { ANIMATION_MS } from './animationQueue';
import { chooseAction } from '../../ai/index';
import { legalActions, type Action, type CardCatalog, type MatchState,
  type PlayerId } from '../../engine/index';

export function needsBot(state: MatchState, bot: PlayerId | null): boolean {
  if (bot === null || state.winner !== null) return false;
  const choice = state.pendingChoices[0];
  return choice ? choice.player === bot : state.activePlayer === bot;
}
export type BotHandIntent = { player: PlayerId; position: number };
export type BotActResult = 'applied' | 'busy' | 'rejected' | 'inactive';
type RunnerOptions = {
  read: () => { state: MatchState; bot: PlayerId | null };
  catalog: CardCatalog;
  act: (action: Action) => boolean | BotActResult;
  error: () => string | undefined;
  isAnimating?: () => boolean;
  skipAnimations?: () => void;
  onFailure?: () => void;
  onIntent?: (intent: BotHandIntent | null) => void;
};
const ANIMATION_POLL_MS = 50;

export function createBotRunner(options: RunnerOptions) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: { callback: () => void; remaining: number; deadline: number } | undefined;
  let paused = false, timerVersion = 0;
  let executing = false, waitingForAnimation = false;
  let generation = 0, turn = -1, count = 0;
  let ending = false, failed = false;
  let intent: { state: MatchState; bot: PlayerId; action: Action; generation: number } | undefined;
  function clearIntent() { intent = undefined; options.onIntent?.(null); }
  function clearTimer() { clearTimeout(timer); timer = undefined; timerVersion++; }
  function cancel() {
    clearTimer(); pending = undefined; clearIntent();
  }
  function stop() {
    cancel();
    paused = false;
    generation++; turn = -1; count = 0;
    ending = false; failed = false; waitingForAnimation = false;
  }
  function fail() {
    stop(); failed = true;
    console.error('Bot stopped: fallback action unavailable or rejected');
    options.onFailure?.();
  }
  function send(action: Action): BotActResult {
    if (paused) return 'busy';
    const result = options.act(action);
    const status = result === true ? 'applied' : result === false ? 'rejected' : result;
    if (status === 'rejected') console.error('Bot action failed', action, options.error());
    return status;
  }
  function endTurn(state: MatchState, bot: PlayerId): BotActResult {
    // Pending choices must be resolved before the engine permits endTurn.
    if (state.pendingChoices[0]?.player === bot) {
      const action = legalActions(state, options.catalog, bot)[0];
      return action ? send(action) : 'rejected';
    }
    return send({ type: 'endTurn', player: bot });
  }
  function finishTurn() {
    if (paused) return;
    try {
      const version = generation;
      options.skipAnimations?.();
      if (paused || version !== generation) return;
      const { state, bot } = options.read();
      if (bot === null || !needsBot(state, bot)) return;
      const result = endTurn(state, bot);
      if (result === 'applied') return;
      if (result === 'busy') { waitingForAnimation = true; return; }
      if (result === 'inactive') { stop(); return; }
    } catch (error) { console.error('Bot fallback failed', error); }
    fail();
  }
  function schedule(delay: number, callback = step) {
    pending = { callback, remaining: delay, deadline: Date.now() + delay };
    arm();
  }
  function arm() {
    if (paused || !pending) return;
    const task = pending, version = generation, token = ++timerVersion;
    task.deadline = Date.now() + task.remaining;
    timer = setTimeout(() => {
      if (version !== generation || token !== timerVersion || paused) return;
      timer = undefined; pending = undefined; task.callback();
    }, task.remaining);
  }
  function pause() {
    if (paused) return;
    paused = true;
    if (pending) pending.remaining = Math.max(0, pending.deadline - Date.now());
    clearTimer();
  }
  function resume() {
    if (!paused) return;
    paused = false;
    const { state, bot } = options.read();
    if (bot === null || !needsBot(state, bot) || intent && !valid()) {
      cancel(); update(); return;
    }
    if (pending) arm();
    else update();
  }
  function valid() {
    const { state, bot } = options.read();
    return intent && intent.state === state && intent.bot === bot
      && intent.generation === generation && needsBot(state, bot);
  }
  function step() {
    if (paused) return;
    if (intent && !valid()) { cancel(); update(); return; }
    const { state, bot } = options.read();
    if (bot === null || !needsBot(state, bot)) { cancel(); return; }
    if (options.isAnimating?.()) { schedule(ANIMATION_POLL_MS); return; }
    const version = generation;
    executing = true;
    try {
      if (ending) finishTurn();
      else if (intent) {
        const result = send(intent.action);
        if (version !== generation) return;
        if (result === 'busy') { schedule(ANIMATION_POLL_MS); return; }
        clearIntent();
        if (result === 'inactive') stop();
        else {
          count++;
          if (result === 'rejected') { ending = true; finishTurn(); }
        }
      }
    } catch (error) {
      clearIntent();
      console.error('Bot decision failed', error);
      ending = true; finishTurn();
    } finally { executing = false; }
    if (version === generation) update();
  }
  function update() {
    if (executing || failed) return;
    const { state, bot } = options.read();
    if (bot === null || !needsBot(state, bot)) {
      cancel(); waitingForAnimation = false; return;
    }
    if (intent && !valid()) cancel();
    if (paused || pending) return;
    if (options.isAnimating?.()) {
      waitingForAnimation = true; schedule(ANIMATION_POLL_MS, update); return;
    }
    if (intent) { schedule(ANIMATION_POLL_MS); return; }
    const waited = waitingForAnimation;
    waitingForAnimation = false;
    if (state.turn !== turn) { turn = state.turn; count = 0; ending = false; }
    if (count >= 40) ending = true;
    if (!ending) {
      const version = generation;
      executing = true;
      try {
        const action = chooseAction(state, options.catalog, bot, { seed: state.turn });
        // A synchronous stop/reset during search must not publish or send an old decision.
        if (version !== generation) return;
        intent = { state, bot, action, generation: version };
        if (!valid()) { clearIntent(); return; }
        if (action.type === 'playCard' && !state.pendingChoices.length) {
          const position = state.players[bot].hand.findIndex(c => c.instanceId === action.instanceId);
          if (position >= 0) options.onIntent?.({ player: bot, position });
        }
        if (version !== generation) return;
      } catch (error) {
        if (version !== generation) return;
        console.error('Bot decision failed', error);
        ending = true;
      } finally { executing = false; }
    }
    if (!waited && state.pendingChoices[0]?.kind === 'mulligan' && count === 0) {
      if (paused) schedule(0); else step();
    } else schedule(ANIMATION_MS.botPause);
  }
  return { update, stop, pause, resume };
}
