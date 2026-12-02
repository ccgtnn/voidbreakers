import { computed, inject, provide, shallowRef, watch, type InjectionKey, type Ref } from 'vue';
import type { EntityRef } from '../../effects/index';
import { actions, act, match, botBusy } from './store';
import { click, highlights, idle, sameRef, type Click, type Selection } from './interaction';

export function createControls(blocked: Readonly<Ref<boolean>> = botBusy) {
  const selection = shallowRef<Selection>(idle);
  const available = computed(() => highlights(selection.value, actions.value));
  watch(match, () => { selection.value = idle; }, { flush: 'sync' });
  function input(value: Click) {
    if (blocked.value || botBusy.value) return;
    const result = click(selection.value, value, actions.value);
    selection.value = result.selection;
    if (result.action) act(result.action);
  }
  function characterClasses(ref: EntityRef) {
    return {
      'attack-ready': available.value.attackers.some(r => sameRef(r, ref)),
      'selected-attacker': selection.value.kind === 'attacker' && sameRef(selection.value.ref, ref),
      'legal-target': available.value.targets.some(r => sameRef(r, ref)),
    };
  }
  return { selection, available, input, characterClasses };
}
const key: InjectionKey<ReturnType<typeof createControls>> = Symbol('controls');
export function provideControls(blocked: Readonly<Ref<boolean>>) {
  const controls = createControls(blocked); provide(key, controls); return controls;
}
export function useControls() { return inject(key)!; }
