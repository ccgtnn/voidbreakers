import type { ChooseOption } from '../../effects/index';
import type { MatchEvent, MatchState, PlayerId, Winner } from '../../engine/index';
import type { AnimationContext } from './castSteps';
import type { AnimationStep } from './animationQueue';
import { ANIMATION_MS, motionFactor } from './animationTiming';

export type StructureKind = 'mulliganDeal' | 'mulliganReturn' | 'mulliganReplace' | 'mulliganSettle'
  | 'coinToss' | 'coinFly' | 'discoverEnter' | 'discoverPick' | 'discoverAuto' | 'discoverFly'
  | 'heroCrack' | 'heroShatter' | 'resultBanner' | 'resultButtons';
export interface StructureCard { cardId: string; instanceId?: number }
export interface StructureScene {
  token?: MatchState['pendingChoices'][number] | undefined;
  player: PlayerId; cards: readonly StructureCard[]; selected: readonly number[];
  branches?: readonly ChooseOption[];
  choice?: 'mulligan' | 'discover' | 'chooseOne'; winner?: Winner; losers?: readonly PlayerId[];
  faceUp: boolean;
}
export function structureStep(kind: StructureKind, structure: StructureScene, reduced = false): AnimationStep {
  const stagger = kind === 'mulliganDeal' ? Math.max(0, structure.cards.length - 1) * ANIMATION_MS.mulliganStagger : 0;
  return { kind, structure, reduced, items: [], duration: (ANIMATION_MS[kind] + stagger) * motionFactor(reduced) };
}
export function choiceScene(state: MatchState, player: PlayerId, faceUp = true): StructureScene | undefined {
  const choice = state.pendingChoices.find(c => c.player === player);
  if (!choice) return;
  if (choice.kind === 'chooseOne') return { token: choice, player, faceUp, choice: choice.kind,
    selected: [], cards: [], branches: choice.branches };
  return { token: choice, player, faceUp, choice: choice.kind, selected: [], cards: choice.kind === 'mulligan'
    ? state.players[player].hand : choice.options.map(cardId => ({ cardId })) };
}
export function choiceEntrance(state: MatchState, player: PlayerId, reduced = false): AnimationStep[] {
  const scene = choiceScene(state, player);
  return scene ? [structureStep(scene.choice === 'mulligan' ? 'mulliganDeal' : 'discoverEnter', scene, reduced)] : [];
}
export const choiceKey = (state: MatchState, player: PlayerId) => {
  const choice = state.pendingChoices.find(c => c.player === player);
  return choice ? `${state.turn}:${player}:${choice.kind}:${choice.kind !== 'mulligan' ? choice.source.instanceId + ':' + choice.options.join(',') : ''}` : '';
};

/** Plan from public events/snapshots; consumed draws must not also fly into the hand. */
export function structurePlan(events: readonly MatchEvent[], context: AnimationContext, reduced: boolean) {
  const steps = new Map<MatchEvent, AnimationStep[]>(), consumed = new Set<MatchEvent>();
  const tail: AnimationStep[] = [];
  const { before, after } = context;
  const faceUp = (player: PlayerId) => player === (context.viewer ?? 0) && player !== context.bot;
  const add = (event: MatchEvent, kinds: StructureKind[], scene: StructureScene) => {
    steps.set(event, kinds.map(kind => structureStep(kind, scene, reduced)));
  };
  const offers = events.filter(e => e.type === 'mulliganOffered');
  if (offers.length && after) {
    for (const e of events) if (e.type === 'cardDrawn') consumed.add(e);
    const first = after.pendingChoices.find(choice => choice.player !== context.bot);
    if (first) {
      const scene = choiceScene(after, first.player, faceUp(first.player));
      if (scene) add(offers[0]!, ['mulliganDeal'], scene);
    }
  }
  for (const [index, event] of events.entries()) {
    if (event.type === 'mulliganDone' && before && after) {
      const old = before.players[event.player].hand;
      const replacements = events.slice(0, index).flatMap(e => e.type === 'cardDrawn' && e.player === event.player ? [e] : []);
      replacements.forEach(e => consumed.add(e));
      // Bot replacements stay real engine draws, without a central scene or duplicate flights.
      if (event.player === context.bot) continue;
      let next = 0;
      const cards = old.map(c => event.replace.includes(c.instanceId) ? replacements[next++]?.card ?? c : c);
      const selected = old.flatMap((c, i) => event.replace.includes(c.instanceId) ? [i] : []);
      const scene: StructureScene = { token: before.pendingChoices.find(c => c.player === event.player && c.kind === 'mulligan'),
        player: event.player, cards, selected, choice: 'mulligan', faceUp: faceUp(event.player) };
      const queue = selected.length ? [structureStep('mulliganReturn', { ...scene, cards: old }, reduced),
        structureStep('mulliganReplace', scene, reduced)] : [];
      queue.push(structureStep('mulliganSettle', scene, reduced));
      steps.set(event, queue);
    }
    if (event.type === 'cardDrawn' && event.card.cardId === 'coin' && events.some(e => e.type === 'mulliganDone')) {
      consumed.add(event);
      add(event, ['coinToss', 'coinFly'], { player: event.player, cards: [event.card], selected: [0], faceUp: true });
    }
    if (event.type === 'discoverChosen') {
      const pending = before?.pendingChoices.find(c => c.kind === 'discover' && c.player === event.player);
      const manual = !event.auto && event.player === (context.viewer ?? 0) && event.player !== context.bot
        && before?.activePlayer === event.player && pending?.kind === 'discover';
      const cards = manual ? pending.options.map(cardId => ({ cardId })) : [{ cardId: event.cardId }];
      const scene: StructureScene = { player: event.player, cards, selected: [manual ? event.index : 0],
        faceUp: faceUp(event.player), ...(manual ? { choice: 'discover', token: pending } : {}) };
      add(event, manual ? ['discoverPick'] : ['discoverAuto', 'discoverFly'], scene);
    }
    if (event.type === 'matchEnded') {
      const losers: PlayerId[] = event.winner === 'draw' ? [0, 1] : [(1 - event.winner) as PlayerId];
      add(event, ['heroCrack', 'heroShatter', 'resultBanner', 'resultButtons'], {
        player: losers[0]!, losers, winner: event.winner, cards: [], selected: [], faceUp: true,
      });
    }
  }
  const pending = after?.pendingChoices[0];
  if (pending?.kind === 'discover' && after && pending.player === (context.viewer ?? 0)
    && pending.player !== context.bot && after.activePlayer === pending.player
    && events.some(e => e.type === 'discoverOffered' && e.player === pending.player)) {
    tail.push(...choiceEntrance(after, pending.player, reduced));
  }
  return { steps, consumed, tail };
}

export function resultPresentation(winner: Winner, viewer: PlayerId, hotSeat: boolean, names: readonly string[]) {
  if (winner === 'draw' || winner === null) return { title: 'Ничья', style: 'draw' };
  if (hotSeat) return { title: `Победа: ${names[winner]}`, style: 'victory' };
  return winner === viewer ? { title: 'Победа', style: 'victory' } : { title: 'Поражение', style: 'defeat' };
}

export function isHumanTurnStart(next: MatchState, before: MatchState, bot: PlayerId | null) {
  return next.winner === null && next.pendingChoices.length === 0 && next.activePlayer !== bot
    && (next.turn !== before.turn || before.pendingChoices.some(c => c.kind === 'mulligan'));
}
export const canPresentTurnBanner = (wanted: boolean, handoff: boolean, busy: boolean) => wanted && !handoff && !busy;
