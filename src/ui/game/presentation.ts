import { preplacement } from './preplacement';
import { computed } from 'vue';
import type { Action, PlayerId } from '../../engine/index';
import type { EntityRef } from '../../effects/index';
import { animationAfter, animationArrived, animationCompleted, animationCompletedSteps, animationEvents,
  animationItems, animationStep, animationBusy, committedPlacements, match, shown } from './store';
import { projectBoardTokens } from './boardTokens';
import { boardMinion, handCard } from './selectors';
import { drawnCards, playedHandIds } from './handPresentation';
import { hideStructureHand, structureHand } from './structureHand';
import { impactDisplay } from './animationView';

/** UI-only rows: supplied snapshots plus existing presentation projections, never an engine state. */
export const presentedPlayers = computed(() => ([0, 1] as PlayerId[]).map(player => {
  const before = shown.value, after = animationAfter.value;
  const completed = [...animationCompleted.value, ...animationArrived.value];
  const active = animationItems.value.filter(item => !animationArrived.value.includes(item));
  const placements = [...committedPlacements.value, ...(preplacement.value ? [preplacement.value] : [])]
    .filter(p => p.player === player);
  const tokens = before.players[player].board.map(m => boardMinion(m, []));
  for (const p of placements) if (!tokens.some(t => t.instanceId === p.minion.instanceId)) {
    tokens.splice(Math.min(p.position, tokens.length), 0, boardMinion(p.minion, []));
  }
  const board = projectBoardTokens(tokens, player, after, completed, active)
    .map(row => {
      const arrival = active.find(i => i.kind === 'summon' && !i.preplaced && i.event.target.instanceId === row.entry.instanceId);
      const placing = preplacement.value?.minion.instanceId === row.entry.instanceId;
      const landing = placing && !preplacement.value?.landed;
      const ref: EntityRef = { kind: 'minion', player, instanceId: row.entry.instanceId };
      return { ...row.entry, ...impactDisplay(ref),
        interactive: !placing && !arrival && match.value.players[player].board.some(m => m.instanceId === ref.instanceId),
        arriving: !!arrival || landing,
        inFlight: arrival?.kind === 'summon' && !!arrival.played || landing };
    });
  const hidden = playedHandIds(player, [...completed, ...active], animationEvents.value);
  const hand = hideStructureHand(before, player, animationCompletedSteps.value) ? []
    : [...structureHand(before, after, player, animationCompletedSteps.value), ...drawnCards(player, completed)]
      .filter((card, index, cards) => !placements.some(p => p.minion.instanceId === card.instanceId)
        && !hidden.has(card.instanceId) && cards.findIndex(c => c.instanceId === card.instanceId) === index);
  return { board, hand };
}));

export function hasPresentedCharacter(ref: EntityRef) {
  return ref.kind === 'hero' || presentedPlayers.value[ref.player]!.board.some(m => m.instanceId === ref.instanceId && !m.arriving);
}
export function hasPresentedChoice(token = match.value.pendingChoices[0]) {
  if (!token) return false;
  const structure = animationStep.value?.structure;
  if (structure?.choice) return structure.token === token;
  return shown.value.pendingChoices.includes(token);
}
export function hasPresentedAction(action: Action) {
  if (!animationBusy.value) return true;
  if ((action.type === 'choose' || action.type === 'mulligan') && !hasPresentedChoice()) return false;
  if (action.type === 'playCard' && preplacement.value?.minion.instanceId !== action.instanceId
    && !presentedPlayers.value[action.player]!.hand.some(c => c.instanceId === action.instanceId)) return false;
  if (action.type === 'attack' && (!hasPresentedCharacter(action.attacker) || !hasPresentedCharacter(action.defender))) return false;
  if ('target' in action && action.target && !hasPresentedCharacter(action.target)) return false;
  return true;
}
export function presentedHand(player: PlayerId, actions: readonly Action[]) {
  return presentedPlayers.value[player]!.hand.map(card => handCard(
    match.value.players[player].hand.find(c => c.instanceId === card.instanceId) ?? card, actions));
}

/** Resolve a displayed gap by stable neighbours against the current engine row. */
export function presentationPosition(player: PlayerId, ids: readonly number[], gap: number) {
  const current = match.value.players[player].board;
  for (const id of ids.slice(gap)) {
    const index = current.findIndex(m => m.instanceId === id);
    if (index >= 0) return index;
  }
  for (const id of ids.slice(0, gap).reverse()) {
    const index = current.findIndex(m => m.instanceId === id);
    if (index >= 0) return index + 1;
  }
  return current.length;
}
