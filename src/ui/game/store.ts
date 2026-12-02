import { computed, shallowReadonly, shallowRef } from 'vue';
import { getDeck, getHero } from '../../content/index';
import { createMatchState, dispatch, legalActions, type Action, type MatchEvent,
  type MatchState } from '../../engine/index';
import { catalog } from './catalog';
import { watchingPlayer } from './selectors';

export const decks = [getDeck('starter-virgil')!, getDeck('starter-soladris')!] as const;
export const heroes = decks.map(deck => getHero(deck.hero)!);
const current = shallowRef<MatchState>(createMatchState());
const events = shallowRef<MatchEvent[]>([]);
const recent = shallowRef<MatchEvent[]>([]);
const error = shallowRef<string>();
let errorTimer: ReturnType<typeof setTimeout> | undefined;
export const match = shallowReadonly(current);
export const lastEvents = shallowReadonly(events);
export const recentEvents = shallowReadonly(recent);
export const lastError = shallowReadonly(error);
export const viewer = computed(() => watchingPlayer(current.value));
export const actions = computed(() => legalActions(current.value, catalog, viewer.value));

export function act(action: Action): boolean {
  const result = dispatch(current.value, action, catalog);
  clearTimeout(errorTimer);
  error.value = result.error;
  if (result.error) {
    errorTimer = setTimeout(() => { error.value = undefined; }, 2000);
    return false;
  }
  current.value = result.state;
  events.value = result.events;
  recent.value = [...recent.value, ...result.events].slice(-5);
  return true;
}

export function newHotSeatMatch() {
  current.value = createMatchState();
  events.value = [];
  recent.value = [];
  act({ type: 'startMatch', seed: Date.now(), decks: [decks[0].cards, decks[1].cards],
    heroPowers: [heroes[0]!.powerCardId, heroes[1]!.powerCardId] });
}
