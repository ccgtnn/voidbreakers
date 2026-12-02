import { ANIMATION_MS } from './animationQueue';
import { chooseAction } from '../../ai/index';
import { legalActions, type Action, type CardCatalog, type MatchState,
  type PlayerId } from '../../engine/index';

export function needsBot(state: MatchState, bot: PlayerId | null): boolean {
  if (bot === null || state.winner !== null) return false;
  const choice = state.pendingChoices[0];
  return choice ? choice.player === bot : state.activePlayer === bot;
}
export type BotActResult = 'applied' | 'busy' | 'rejected' | 'inactive';
type RunnerOptions = {
  read: () => { state: MatchState; bot: PlayerId | null };
  catalog: CardCatalog;
  act: (action: Action) => boolean | BotActResult;
  error: () => string | undefined;
  isAnimating?: () => boolean;
  skipAnimations?: () => void;
  onFailure?: () => void;
};
const ANIMATION_POLL_MS = 50;

export function createBotRunner(options: RunnerOptions) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let executing = false, waitingForAnimation = false;
  let generation = 0, turn = -1, count = 0;
  let ending = false, failed = false;
  function stop() {
    clearTimeout(timer); timer = undefined;
    generation++; turn = -1; count = 0;
    ending = false; failed = false; waitingForAnimation = false;
  }
  function fail() {
    stop(); failed = true;
    console.error('Bot stopped: fallback action unavailable or rejected');
    options.onFailure?.();
  }
  function send(action: Action): BotActResult {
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
    try {
      options.skipAnimations?.();
      const { state, bot } = options.read();
      if (bot === null || !needsBot(state, bot)) return;
      const result = endTurn(state, bot);
      if (result === 'applied') return;
      if (result === 'busy') { waitingForAnimation = true; return; }
      if (result === 'inactive') { stop(); return; }
    } catch (error) { console.error('Bot fallback failed', error); }
    fail();
  }
  function schedule(delay: number) { timer = setTimeout(step, delay); }
  function waitForAnimation(): boolean {
    if (options.isAnimating?.()) {
      waitingForAnimation = true; schedule(ANIMATION_POLL_MS); return true;
    }
    if (waitingForAnimation) {
      waitingForAnimation = false; schedule(ANIMATION_MS.botPause); return true;
    }
    return false;
  }
  function step() {
    timer = undefined;
    const { state, bot } = options.read();
    if (bot === null || !needsBot(state, bot) || waitForAnimation()) return;
    const version = generation;
    executing = true;
    try {
      if (state.turn !== turn) { turn = state.turn; count = 0; ending = false; }
      if (ending || count >= 40) {
        ending = true; finishTurn();
      } else {
        const action = chooseAction(state, options.catalog, bot, { seed: state.turn });
        const result = send(action);
        if (result === 'busy') waitingForAnimation = true;
        else if (result === 'inactive') stop();
        else {
          count++;
          if (result === 'rejected') { ending = true; finishTurn(); }
        }
      }
    } catch (error) {
      console.error('Bot decision failed', error);
      ending = true; finishTurn();
    } finally { executing = false; }
    if (version === generation) update();
  }
  function update() {
    if (executing || failed) return;
    const { state, bot } = options.read();
    if (!needsBot(state, bot)) {
      clearTimeout(timer); timer = undefined; waitingForAnimation = false; return;
    }
    if (timer !== undefined || waitForAnimation()) return;
    if (state.pendingChoices[0]?.kind === 'mulligan' && count === 0) step();
    else schedule(ANIMATION_MS.botPause);
  }
  return { update, stop };
}
