import type { Action } from '../../engine/index';
import type { EntityRef } from '../../effects/index';
import { click, highlights, idle, sameRef, type Click, type Selection, type InteractionResult } from './interaction';

export type DragState = { kind: 'idle' } | { kind: 'dragging'; selection: Selection };
export type DropZone = { kind: 'hand' } | { kind: 'outside' } | { kind: 'above'; target?: EntityRef | undefined }
  | { kind: 'board'; position: number; target?: EntityRef | undefined };
export const noDrag: DragState = { kind: 'idle' };

/** Coordinates are logical scene pixels. Equality inserts AFTER the token. */
export function insertionPosition(x: number, centers: readonly number[]): number {
  return centers.filter(center => center <= x).length;
}
export function scenePoint(x: number, y: number, left: number, top: number, scale: number) {
  return { x: (x - left) / scale, y: (y - top) / scale };
}
/** Threshold stays in screen pixels, independent of scene scaling. */
export function crossedDragThreshold(start: { x: number; y: number }, point: { x: number; y: number }) {
  return Math.hypot(point.x - start.x, point.y - start.y) > 10;
}
export function beginDrag(input: Click, actions: readonly Action[]): DragState {
  const available = highlights(idle, actions);
  if (input.kind === 'card' && available.cards.includes(input.instanceId)) {
    return { kind: 'dragging', selection: input };
  }
  if (input.kind === 'heroPower' && available.heroPower) {
    return { kind: 'dragging', selection: input };
  }
  if (input.kind === 'character' && available.attackers.some(ref => sameRef(ref, input.ref))) {
    return { kind: 'dragging', selection: { kind: 'attacker', ref: input.ref } };
  }
  return noDrag;
}
export function dropDrag(drag: DragState, zone: DropZone, actions: readonly Action[]): InteractionResult {
  if (drag.kind === 'idle' || zone.kind === 'hand' || zone.kind === 'outside') return { selection: idle };
  const selection = drag.selection;
  const available = highlights(selection, actions);
  if (available.positions.length) {
    if (zone.kind !== 'board' || !available.positions.includes(zone.position)) return { selection: idle };
    return click(selection, { kind: 'position', position: zone.position }, actions);
  }
  if (zone.target && available.targets.some(ref => sameRef(ref, zone.target!))) {
    return click(selection, { kind: 'character', ref: zone.target }, actions);
  }
  if (available.targets.length) return { selection: idle };
  // Re-enter through interaction so even targetless drops use the original legal action.
  if (selection.kind === 'card') return click(idle, selection, actions);
  if (selection.kind === 'heroPower') return click(idle, selection, actions);
  return { selection: idle };
}
