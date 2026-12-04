import { hasPresentedAction } from './presentation';
import { playerSettings } from './playerSettings';
import { turnExpired } from './turnTimerState';
import { settingsOpen, setSettingsOpen } from './settingsPanelState';
import { preplacement } from './preplacement';
import type { PlayOrigin, Preplacement } from './castSteps';
import { computed, shallowReactive, shallowReadonly, shallowRef } from 'vue';
import { getHero, heroes as contentHeroes, type HeroDef } from '../../content/index';
import { getStarterDeck, type MatchPicks } from './heroSelection';
import { createMatchState, dispatch, legalActions, type Action, type MatchEvent,
  type MatchState, type PlayerId } from '../../engine/index';
import { catalog } from './catalog';
import { watchingPlayer } from './selectors';
import { createAnimationPlayback } from './animationPlayback';
import { choiceEntrance, choiceKey } from './structureSteps';
import { createBotRunner, needsBot, type BotActResult, type BotHandIntent } from './botRunner';

const defaultHeroes = [getHero('virgil')!, getHero('soladris')!] as const;
const activeHeroes = shallowReactive<[HeroDef, HeroDef]>([...defaultHeroes]);
export const heroes = shallowReadonly(activeHeroes);
export type MatchMode = 'bot' | 'hot-seat';
const selectedMode = shallowRef<MatchMode | null>(null);
const botSide = shallowRef<PlayerId | null>(null);
const failedBot = shallowRef(false);
export const botFailure = shallowReadonly(failedBot);
export const mode = shallowReadonly(selectedMode);
export const botPlayer = shallowReadonly(botSide);
const current = shallowRef<MatchState>(createMatchState());
const events = shallowRef<MatchEvent[]>([]);
const recent = shallowRef<MatchEvent[]>([]);
const error = shallowRef<string>();
let errorTimer: ReturnType<typeof setTimeout> | undefined;
export const match = shallowReadonly(current);
const playback = createAnimationPlayback(current.value, () => playerSettings.animationSpeeds.value);
const presentedChoices = new Set<string>();
export const committedPlacements = playback.preplacements;
export const shown = playback.shown;
export const animationAfter = playback.after;
export const animationEvents = playback.events;
export const animationStep = playback.step;
export const animationItems = playback.visibleItems;
export const animationCompleted = playback.completed;
export const animationCompletedSteps = playback.completedSteps;
export const animationBusy = playback.busy;
export const animationPaused = playback.paused;
export const pauseAnimations = playback.pause;
export const resumeAnimations = playback.resume;
export const animationSpeeds = computed(() => playback.busy.value ? playback.speeds.value : playerSettings.animationSpeeds.value);
export const retainBoardMotion = playback.retainMotion;
export const startVisualPhase = playback.startVisual;
export const arriveAnimationItem = playback.arrive;
export const animationArrived = playback.arrived;
export const skipAnimations = playback.skip;
/** Enter choices only after privacy handoff; replay uses the existing queue without dispatch. */
export function presentChoice() {
  if (animationBusy.value || botBusy.value || selectedMode.value === null) return;
  const state = shown.value, pending = state.pendingChoices[0];
  if (!pending || pending.player !== viewer.value || pending.kind === 'discover' && state.activePlayer !== pending.player) return;
  const key = choiceKey(state, pending.player);
  if (presentedChoices.has(key)) return;
  presentedChoices.add(key);
  playback.startSteps(state, state, choiceEntrance(state, pending.player, reducedMotion()));
}
export function reducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}
export const lastEvents = shallowReadonly(events);
export const recentEvents = shallowReadonly(recent);
export const lastError = shallowReadonly(error);
export const viewer = computed<PlayerId>(() => botSide.value === null
  ? watchingPlayer(current.value) : (1 - botSide.value) as PlayerId);
export const shownViewer = computed<PlayerId>(() => botSide.value === null
  ? watchingPlayer(shown.value) : (1 - botSide.value) as PlayerId);
export const botBusy = computed(() => selectedMode.value === 'bot' && !failedBot.value && needsBot(current.value, botSide.value));
export const canOpenSettings = computed(() => !animationBusy.value && !botBusy.value
  && (!preplacement.value || preplacement.value.landed));
export const inputBusy = computed(() => settingsOpen.value || turnExpired.value || failedBot.value || botBusy.value
  || selectedMode.value === 'hot-seat' && viewer.value !== shownViewer.value);
export const actions = computed(() => selectedMode.value === null || inputBusy.value
  ? [] : legalActions(current.value, catalog, viewer.value));
const handIntent = shallowRef<BotHandIntent | null>(null);
export const botHandIntent = shallowReadonly(handIntent);
const runner = createBotRunner({
  onIntent: intent => { handIntent.value = intent; },
  read: () => ({ state: current.value, bot: failedBot.value ? null : botSide.value }), catalog,
  isAnimating: () => animationBusy.value,
  skipAnimations: playback.skip,
  onFailure: () => { playback.skip(); failedBot.value = true; },
  act: action => act(action, 'bot'), error: () => error.value,
});

export function act(action: Action, source: 'bot'): BotActResult;
export function act(action: Action, source?: 'player', origin?: PlayOrigin, placed?: Preplacement): boolean;
export function act(action: Action, source: 'player' | 'bot' = 'player', origin?: PlayOrigin, placed?: Preplacement): boolean | BotActResult {
  const result = attempt(action, source, origin, placed);
  return source === 'bot' ? result : result === 'applied';
}
export function actOnTimeout(action: Action): boolean {
  return turnExpired.value && (action.type === 'choose' || action.type === 'endTurn')
    && attempt(action, 'timeout') === 'applied';
}
function attempt(action: Action, source: 'player' | 'bot' | 'timeout', origin?: PlayOrigin, placed?: Preplacement): BotActResult {
  if (selectedMode.value === null || failedBot.value) return 'inactive';
  if (settingsOpen.value) return 'busy';
  if (source === 'player' && turnExpired.value) return 'inactive';
  if (animationBusy.value && (source !== 'player' || selectedMode.value === 'hot-seat' && viewer.value !== shownViewer.value)) return 'busy';
  if (botSide.value !== null) {
    if (source !== 'bot' && (botBusy.value || !('player' in action) || action.player !== viewer.value)) return 'inactive';
    if (source === 'bot' && (!needsBot(current.value, botSide.value) || !('player' in action)
      || action.player !== botSide.value)) return 'inactive';
  }
  if (source === 'player' && !hasPresentedAction(action)) return 'rejected';
  return apply(action, origin, placed) ? 'applied' : 'rejected';
}

function apply(action: Action, origin?: PlayOrigin, placed?: Preplacement): boolean {
  const result = dispatch(current.value, action, catalog);
  clearTimeout(errorTimer);
  error.value = result.error;
  if (result.error) {
    errorTimer = setTimeout(() => { error.value = undefined; }, 2000);
    return false;
  }
  if (action.type === 'choose') presentedChoices.delete(choiceKey(current.value, action.player));
  // Hot-seat opening is presented after "Я готов", never behind the privacy curtain.
  if (action.type === 'startMatch' && botSide.value === null) playback.reset(result.state);
  else playback.enqueue(current.value, result.state, result.events, reducedMotion(), { viewer: viewer.value, bot: botSide.value,
    ...(action.type === 'playCard' && action.position !== undefined ? { position: action.position } : {}), ...(origin ? { origin } : {}), ...(placed ? { preplacement: placed } : {}) });
  const pending = result.state.pendingChoices[0];
  if (pending?.kind === 'discover' && pending.player === viewer.value && pending.player === result.state.activePlayer
    && result.events.some(e => e.type === 'discoverOffered' && e.player === pending.player)) {
    presentedChoices.add(choiceKey(result.state, pending.player));
  }
  current.value = result.state;
  events.value = result.events;
  recent.value = [...recent.value, ...result.events].slice(-5);
  runner.update();
  return true;
}

function reset() {
  runner.stop();
  preplacement.value = undefined;
  turnExpired.value = false;
  failedBot.value = false;
  clearTimeout(errorTimer);
  error.value = undefined;
  current.value = createMatchState();
  playback.reset(current.value);
  events.value = [];
  recent.value = [];
  presentedChoices.clear();
  setSettingsOpen(false);
}

export function newMatch(nextMode: MatchMode, picks?: MatchPicks, random = Math.random) {
  if (!picks) {
    startMatch(nextMode, defaultHeroes);
    return;
  }
  const player = getHero(picks.player);
  const opponent = picks.opponent === null && nextMode === 'bot'
    ? contentHeroes[Math.floor(random() * contentHeroes.length)]
    : getHero(picks.opponent ?? '');
  if (!player || !opponent) throw new Error('Не удалось определить героев матча');
  startMatch(nextMode, nextMode === 'bot' ? [opponent, player] : [player, opponent]);
}

export function restartMatch() {
  if (selectedMode.value !== null) startMatch(selectedMode.value, heroes);
}

function startMatch(nextMode: MatchMode, [first, second]: readonly [HeroDef, HeroDef]) {
  const firstDeck = getStarterDeck(first.id);
  const secondDeck = getStarterDeck(second.id);
  if (!firstDeck || !secondDeck) throw new Error('Не найдена стартовая колода героя');
  selectedMode.value = nextMode;
  botSide.value = null;
  reset();
  botSide.value = nextMode === 'bot' ? 0 : null;
  activeHeroes.splice(0, 2, first, second);
  apply({ type: 'startMatch', seed: Date.now(), decks: [firstDeck.cards, secondDeck.cards],
    heroPowers: [first.powerCardId, second.powerCardId] });
  if (nextMode === 'bot' && current.value.pendingChoices.some(c => c.player === viewer.value)) {
    presentedChoices.add(choiceKey(current.value, viewer.value));
  }
  runner.update();
}

export function goToMenu() {
  selectedMode.value = null;
  botSide.value = null;
  reset();
}

export function newHotSeatMatch() { newMatch('hot-seat'); }

/** Presentation bridge; the sandbox owns positions and sequencing, never an active match. */
export function createSandboxPresentation() {
  activeHeroes.splice(0, 2, ...defaultHeroes);
  goToMenu();
  return {
    load(state: MatchState) { goToMenu(); current.value = state; playback.reset(state); },
    act: (action: Action) => apply(action),
    close: goToMenu,
  };
}
