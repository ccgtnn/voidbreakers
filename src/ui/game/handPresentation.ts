import type { CardInstance, PlayerId } from '../../engine/index';
import type { AnimationItem } from './animationQueue';

/** Completed flights become hand cards while the original shown snapshot is held. */
export function drawnCards(player: PlayerId, completed: readonly AnimationItem[]): CardInstance[] {
  return completed.flatMap(item => item.kind === 'draw' && item.event.player === player ? [item.event.card] : []);
}

/** Opening hot-seat dealing must not reveal a hand before its first handoff. */
export const isFaceUpDraw = (player: PlayerId, viewer: PlayerId, turn: number) => player === viewer && turn > 0;
