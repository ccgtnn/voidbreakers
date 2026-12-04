import { computed, onScopeDispose, inject, provide, shallowRef, watch, type InjectionKey, type Ref } from 'vue';
import { preplacement, beginPreplacement } from './preplacement';
import { groupSpeed } from './animationSpeed';
import type { EntityRef } from '../../effects/index';
import { actions, act, match, botBusy, inputBusy, viewer, reducedMotion, animationSpeeds } from './store';
import { hasPresentedAction } from './presentation';
import { settingsOpen } from './settingsPanelState';
import { click, highlights, idle, sameRef, type Click, type Selection, type InteractionResult } from './interaction';

export function createControls(blocked: Readonly<Ref<boolean>> = inputBusy) {
  const gesturing = shallowRef(false);
  const dropPosition = shallowRef<number>();
  const isBlocked = computed(() => blocked.value || botBusy.value || inputBusy.value);
  const selection = shallowRef<Selection>(idle);
  let playPoint: { x: number; y: number } | undefined;
  const presentedActions = computed(() => actions.value.filter(hasPresentedAction));
  const available = computed(() => {
    const value = highlights(selection.value, presentedActions.value);
    return preplacement.value && !preplacement.value.landed ? { ...value, targets: [] } : value;
  });
  watch(match, cancelSelection, { flush: 'sync' });
  watch(isBlocked, blocked => { if (blocked) cancelSelection(); }, { flush: 'sync' });
  onScopeDispose(cancelSelection);
  watch(settingsOpen, open => { if (open) cancelSelection(); }, { flush: 'sync' });
  function input(value: Click, button = 0) {
    if (isBlocked.value && value.kind !== 'cancel') return;
    if (preplacement.value && !preplacement.value.landed && value.kind === 'character') return;
    apply(click(selection.value, value, presentedActions.value, button));
  }
  function apply(result: InteractionResult, point?: { x: number; y: number }) {
    if (isBlocked.value && result.selection.kind !== 'idle') return;
    if (preplacement.value && !preplacement.value.landed && result.action) return;
    if (point) playPoint = point;
    else if (result.selection.kind === 'card' && (selection.value.kind !== 'card'
      || selection.value.instanceId !== result.selection.instanceId)) playPoint = undefined;
    const selected = result.selection;
    const placed = preplacement.value;
    if (selected.kind !== 'card' || placed && (selected.instanceId !== placed.minion.instanceId || selected.position !== placed.position)) {
      if (!result.action) preplacement.value = undefined;
    }
    selection.value = selected;
    if (selected.kind === 'card' && selected.position !== undefined && !preplacement.value) {
      const card = match.value.players[viewer.value].hand.find(c => c.instanceId === selected.instanceId);
      const options = highlights(selected, presentedActions.value);
      if (card && options.targets.length) beginPreplacement(card, viewer.value, selected.position, match.value.turn,
        reducedMotion(), groupSpeed(animationSpeeds.value, 'effects'), playPoint ? { instanceId: card.instanceId, ...playPoint } : undefined);
    }
    if (result.action && presentedActions.value.includes(result.action)) {
      const origin = result.action.type === 'playCard' && playPoint ? { instanceId: result.action.instanceId, ...playPoint } : undefined;
      if (placed?.landed && result.action.type === 'playCard' && placed.minion.instanceId === result.action.instanceId) {
        act(result.action, 'player', origin, { minion: placed.minion, player: placed.player, position: placed.position });
        preplacement.value = undefined;
      } else act(result.action, 'player', origin);
    }
    if (result.selection.kind === 'idle') playPoint = undefined;
  }
  function cancelSelection() {
    preplacement.value = undefined;
    selection.value = idle; playPoint = undefined; dropPosition.value = undefined; gesturing.value = false;
  }
  function characterClasses(ref: EntityRef) {
    return {
      'attack-ready': available.value.attackers.some(r => sameRef(r, ref)),
      'selected-attacker': selection.value.kind === 'attacker' && sameRef(selection.value.ref, ref),
      'legal-target': available.value.targets.some(r => sameRef(r, ref)),
    };
  }
  return { presentedActions, selection, available, input, apply, cancelSelection, isBlocked, dropPosition, gesturing, characterClasses };
}
const key: InjectionKey<ReturnType<typeof createControls>> = Symbol('controls');
export function provideControls(blocked: Readonly<Ref<boolean>>) {
  const controls = createControls(blocked); provide(key, controls); return controls;
}
export function useControls() { return inject(key)!; }
