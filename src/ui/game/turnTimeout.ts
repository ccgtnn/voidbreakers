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
  function stop() { stopped = true; clearTimeout(timer); }
  function step() {
    timer = undefined;
    if (stopped || !options.isCurrent()) return;
    if (options.isAnimating()) { timer = setTimeout(step, 50); return; }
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
    if (action.type === 'choose' && !stopped) timer = setTimeout(step, 50);
    else stop();
  }
  function start() {
    if (started || stopped) return;
    started = true;
    options.cancelSelection();
    step();
  }
  return { start, stop };
}
