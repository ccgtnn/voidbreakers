import { computed, shallowReadonly, shallowRef } from 'vue';
import { getDeck, getHero } from '../../content/index';
import { createMatchState, dispatch, legalActions, type Action, type MatchEvent,
  type MatchState, type PlayerId } from '../../engine/index';
import { catalog } from './catalog';
import { watchingPlayer } from './selectors';
import { createAnimationPlayback } from './animationPlayback';
import { createBotRunner, needsBot } from './botRunner';

export const decks = [getDeck('starter-virgil')!, getDeck('starter-soladris')!] as const;
export const heroes = decks.map(deck => getHero(deck.hero)!);
export type MatchMode = 'bot' | 'hot-seat';
const selectedMode = shallowRef<MatchMode | null>(null);
const botSide = shallowRef<PlayerId | null>(null);
const botFailed = shallowRef(false);
export const mode = shallowReadonly(selectedMode);
export const botPlayer = shallowReadonly(botSide);
const current = shallowRef<MatchState>(createMatchState());
const events = shallowRef<MatchEvent[]>([]);
const recent = shallowRef<MatchEvent[]>([]);
const error = shallowRef<string>();
let errorTimer: ReturnType<typeof setTimeout> | undefined;
export const match = shallowReadonly(current);
const playback = createAnimationPlayback(current.value);
export const shown = playback.shown;
export const animationStep = playback.step;
export const animationCompleted = playback.completed;
export const animationBusy = playback.busy;
export const skipAnimations = playback.skip;
export function reducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}
export const lastEvents = shallowReadonly(events);
export const recentEvents = shallowReadonly(recent);
export const lastError = shallowReadonly(error);
export const viewer = computed<PlayerId>(() => botSide.value === null || botFailed.value
  ? watchingPlayer(current.value) : (1 - botSide.value) as PlayerId);
export const shownViewer = computed<PlayerId>(() => botSide.value === null || botFailed.value
  ? watchingPlayer(shown.value) : (1 - botSide.value) as PlayerId);
export const botBusy = computed(() => selectedMode.value === 'bot' && !botFailed.value && needsBot(current.value, botSide.value));
export const inputBusy = computed(() => botBusy.value || animationBusy.value);
export const actions = computed(() => selectedMode.value === null || botBusy.value
  ? [] : legalActions(current.value, catalog, viewer.value));
const runner = createBotRunner({
  read: () => ({ state: current.value, bot: botFailed.value ? null : botSide.value }), catalog,
  animationDelay: playback.remaining,
  onFailure: () => { botFailed.value = true; },
  act: action => act(action, 'bot'), error: () => error.value,
});

export function act(action: Action, source: 'player' | 'bot' = 'player'): boolean {
  if (selectedMode.value === null || animationBusy.value) return false;
  if (botSide.value !== null && !botFailed.value) {
    if (source === 'player' && (botBusy.value || !('player' in action) || action.player !== viewer.value)) return false;
    if (source === 'bot' && (!needsBot(current.value, botSide.value) || !('player' in action)
      || action.player !== botSide.value)) return false;
  }
  return apply(action);
}

function apply(action: Action): boolean {
  const result = dispatch(current.value, action, catalog);
  clearTimeout(errorTimer);
  error.value = result.error;
  if (result.error) {
    errorTimer = setTimeout(() => { error.value = undefined; }, 2000);
    return false;
  }
  playback.start(current.value, result.state, result.events, reducedMotion());
  current.value = result.state;
  events.value = result.events;
  recent.value = [...recent.value, ...result.events].slice(-5);
  runner.update();
  return true;
}

function reset() {
  runner.stop();
  botFailed.value = false;
  clearTimeout(errorTimer);
  error.value = undefined;
  current.value = createMatchState();
  playback.reset(current.value);
  events.value = [];
  recent.value = [];
}

export function newMatch(nextMode: MatchMode) {
  selectedMode.value = nextMode;
  botSide.value = null;
  reset();
  apply({ type: 'startMatch', seed: Date.now(), decks: [decks[0].cards, decks[1].cards],
    heroPowers: [heroes[0]!.powerCardId, heroes[1]!.powerCardId] });
  botSide.value = nextMode === 'bot' ? 0 : null;
  runner.update();
}

export function goToMenu() {
  selectedMode.value = null;
  botSide.value = null;
  reset();
}

export function newHotSeatMatch() { newMatch('hot-seat'); }
