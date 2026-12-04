import { legalActions, type Action, type CardCatalog, type MatchState } from '../../engine/index';

type Options = {
  read: () => MatchState;
  catalog: CardCatalog;
  isAnimating: () => boolean;
  isCurrent: () => boolean;
  cancelSelection: () => void;
  act: (action: Action) => boolean;
  onFailure: (reason: 'no action' | 'action rejected') => void;
  random: () => number;
};

/** One expiry per turn; animation flags, never elapsed animation durations, gate dispatch. */
export function createTurnTimeout(options: Options) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let started = false, stopped = false;
  let paused = false, generation = 0, deadline = 0, remaining: number | undefined;
  function clearTimer() { generation++; clearTimeout(timer); timer = undefined; }
  function stop() { stopped = true; paused = false; remaining = undefined; clearTimer(); }
  function schedule(delay: number) {
    remaining = delay;
    if (paused || stopped) return;
    const version = generation;
    deadline = Date.now() + delay;
    timer = setTimeout(() => { if (version === generation) step(); }, delay);
  }
  function pause() {
    if (paused || stopped) return;
    paused = true;
    if (timer !== undefined) remaining = Math.max(0, deadline - Date.now());
    clearTimer();
  }
  function resume() {
    if (!paused || stopped) return;
    paused = false;
    if (started) schedule(remaining ?? 0);
  }
  function step() {
    if (paused || stopped || !options.isCurrent()) return;
    timer = undefined; remaining = undefined; generation++;
    if (options.isAnimating()) { schedule(50); return; }
    const state = options.read();
    const choices = legalActions(state, options.catalog, state.pendingChoices[0]?.player ?? state.activePlayer);
    const offered = choices.filter(action => action.type === 'choose');
    const action = offered.length
      ? offered[Math.min(offered.length - 1, Math.max(0, Math.floor(options.random() * offered.length)))]
      : choices.find(action => action.type === 'endTurn');
    if (!action || !options.act(action)) {
      stop();
      options.onFailure(action ? 'action rejected' : 'no action');
      return;
    }
    if (action.type === 'choose' && !stopped) schedule(50);
    else stop();
  }
  function start() {
    if (started || stopped) return;
    started = true;
    options.cancelSelection();
    step();
  }
  return { start, stop, pause, resume };
}
