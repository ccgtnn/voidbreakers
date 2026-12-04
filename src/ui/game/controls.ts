import { computed, inject, provide, shallowRef, watch, type InjectionKey, type Ref } from 'vue';
import type { EntityRef } from '../../effects/index';
import { actions, act, match, botBusy, inputBusy } from './store';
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
  const available = computed(() => highlights(selection.value, presentedActions.value));
  watch(match, () => { selection.value = idle; playPoint = undefined; }, { flush: 'sync' });
  watch(settingsOpen, open => { if (open) cancelSelection(); }, { flush: 'sync' });
  function input(value: Click, button = 0) {
    if (isBlocked.value) return;
    apply(click(selection.value, value, presentedActions.value, button));
  }
  function apply(result: InteractionResult, point?: { x: number; y: number }) {
    if (isBlocked.value) return;
    if (point) playPoint = point;
    else if (result.selection.kind === 'card' && (selection.value.kind !== 'card'
      || selection.value.instanceId !== result.selection.instanceId)) playPoint = undefined;
    selection.value = result.selection;
    if (result.action && presentedActions.value.includes(result.action)) {
      const origin = result.action.type === 'playCard' && playPoint ? { instanceId: result.action.instanceId, ...playPoint } : undefined;
      act(result.action, 'player', origin);
    }
    if (result.selection.kind === 'idle') playPoint = undefined;
  }
  function cancelSelection() {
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
