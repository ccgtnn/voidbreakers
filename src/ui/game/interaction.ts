import type { Action } from '../../engine/index';
import type { EntityRef } from '../../effects/index';

export type Selection = { kind: 'idle' } | { kind: 'card'; instanceId: number; position?: number }
  | { kind: 'attacker'; ref: EntityRef } | { kind: 'heroPower' } | { kind: 'choice'; index: number };
export type Click = { kind: 'card'; instanceId: number } | { kind: 'character'; ref: EntityRef }
  | { kind: 'choice'; index: number } | { kind: 'position'; position: number } | { kind: 'heroPower' } | { kind: 'cancel' };
export const idle: Selection = { kind: 'idle' };
export function sameRef(a: EntityRef, b: EntityRef): boolean {
  return a.kind === b.kind && a.player === b.player && a.instanceId === b.instanceId;
}
function candidates(selection: Selection, actions: readonly Action[]) {
  return actions.filter(a => {
    switch (selection.kind) {
      case 'card': return a.type === 'playCard' && a.instanceId === selection.instanceId
        && (selection.position === undefined || a.position === selection.position);
      case 'attacker': return a.type === 'attack' && sameRef(a.attacker, selection.ref);
      case 'heroPower': return a.type === 'heroPower';
      case 'choice': return a.type === 'choose' && a.index === selection.index;
      default: return false;
    }
  });
}
function uniqueRefs(refs: EntityRef[]) {
  return refs.filter((ref, i) => refs.findIndex(other => sameRef(ref, other)) === i);
}
export function highlights(selection: Selection, actions: readonly Action[]) {
  const options = candidates(selection, actions);
  const positions = selection.kind === 'card' && selection.position === undefined
    ? [...new Set(options.flatMap(a => a.type === 'playCard' && a.position !== undefined ? [a.position] : []))] : [];
  return {
    cards: [...new Set(actions.flatMap(a => a.type === 'playCard' ? [a.instanceId] : []))],
    attackers: uniqueRefs(actions.flatMap(a => a.type === 'attack' ? [a.attacker] : [])),
    positions,
    targets: positions.length ? [] : uniqueRefs(options.flatMap(a => a.type === 'attack' ? [a.defender]
      : (a.type === 'playCard' || a.type === 'heroPower' || a.type === 'choose') && a.target ? [a.target] : [])),
    heroPower: actions.some(a => a.type === 'heroPower'),
  };
}
export type InteractionResult = { selection: Selection; action?: Action };
function selectOrAct(selection: Selection, actions: readonly Action[]): InteractionResult {
  const options = candidates(selection, actions);
  if (options.length === 1) {
    const action = options[0]!;
    if ((action.type === 'playCard' && action.target === undefined
      && (action.position === undefined || (selection.kind === 'card' && selection.position !== undefined)))
      || ((action.type === 'heroPower' || action.type === 'choose') && action.target === undefined)) return { selection: idle, action };
  }
  return { selection };
}
export function click(selection: Selection, input: Click, actions: readonly Action[], button = 0): InteractionResult {
  if (button !== 0) return { selection };
  if (input.kind === 'cancel') return { selection: idle };
  if (input.kind === 'choice') {
    return actions.some(a => a.type === 'choose' && a.index === input.index)
      ? selectOrAct(input, actions) : { selection };
  }
  if (input.kind === 'card') {
    if (selection.kind === 'card' && selection.instanceId === input.instanceId) return { selection: idle };
    if (!highlights(idle, actions).cards.includes(input.instanceId)) return { selection };
    return selectOrAct({ kind: 'card', instanceId: input.instanceId }, actions);
  }
  if (input.kind === 'heroPower') {
    if (selection.kind === 'heroPower') return { selection: idle };
    return highlights(idle, actions).heroPower ? selectOrAct({ kind: 'heroPower' }, actions) : { selection };
  }
  if (input.kind === 'position') {
    if (selection.kind !== 'card' || !highlights(selection, actions).positions.includes(input.position)) return { selection };
    return selectOrAct({ ...selection, position: input.position }, actions);
  }
  if (selection.kind === 'attacker' && sameRef(selection.ref, input.ref)) return { selection: idle };
  if (highlights(selection, actions).targets.some(ref => sameRef(ref, input.ref))) {
    const action = candidates(selection, actions).find(a => a.type === 'attack'
      ? sameRef(a.defender, input.ref) : (a.type === 'playCard' || a.type === 'heroPower' || a.type === 'choose')
        && a.target && sameRef(a.target, input.ref));
    if (action) return { selection: idle, action };
  }
  return highlights(idle, actions).attackers.some(ref => sameRef(ref, input.ref))
    ? { selection: { kind: 'attacker', ref: input.ref } } : { selection };
}
