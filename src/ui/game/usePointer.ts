import { preplacement } from './preplacement';
import { characterKey } from './animationQueue';
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch, type Ref } from 'vue';
import { getStat } from '../../engine/index';
import { match, viewer } from './store';
import { catalog } from './catalog';
import { useControls } from './controls';
import { beginDrag, crossedDragThreshold, dropDrag, noDrag, scenePoint, type DragState } from './drag';
import type { Click } from './interaction';
import { createCardHold } from './cardHold';
import { settingsOpen } from './settingsPanelState';
import { controlElement, controlInput, geometry } from './pointerGeometry';

export function usePointer(scene: Ref<HTMLElement | undefined>) {
  const controls = useControls();
  const drag = shallowRef<DragState>(noDrag);
  const point = ref({ x: 0, y: 0 });
  const origin = ref({ x: 0, y: 0 });
  const preview = shallowRef<{ card: NonNullable<ReturnType<typeof catalog.get>>; cost?: number | undefined }>();
  let pending: { id: number; x: number; y: number; input?: Click | undefined; element: HTMLElement | null } | undefined;
  const hold = createCardHold(() => { inspect(pending?.element ?? null); }, () => { preview.value = undefined; });
  let measuring: ReturnType<typeof geometry> | undefined;
  let consumed = false, inspecting = false, cardContext = false;
  const card = computed(() => {
    const selection = drag.value.kind === 'dragging' ? drag.value.selection : undefined;
    return selection?.kind === 'card' ? match.value.players[viewer.value].hand
      .find(c => c.instanceId === selection.instanceId) : undefined;
  });
  const ghost = computed(() => card.value && catalog.get(card.value.cardId));
  const ghostCost = computed(() => card.value?.stats.cost
    ? getStat(card.value.stats.cost)
    : ghost.value?.cost);
  const arrow = computed(() => {
    if (preview.value) return false;
    const selection = controls.selection.value;
    const targets = controls.available.value.targets;
    return targets.length > 0 && (drag.value.kind === 'dragging'
      ? selection.kind !== 'card' || selection.position !== undefined || point.value.y < (measuring?.handY ?? 0)
      : selection.kind === 'card' && selection.position !== undefined);
  });
  watch(() => preplacement.value?.landed, landed => {
    const placed = preplacement.value;
    if (!landed || !placed || !scene.value) return;
    const element = scene.value.querySelector<HTMLElement>(`[data-character="${characterKey({ kind: 'minion', player: placed.player, instanceId: placed.minion.instanceId })}"]`);
    if (element) origin.value = geometry(scene.value).center(element);
  }, { flush: 'post' });
  function clearTimer() { hold.move(); }
  function reset() {
    if (pending && scene.value?.hasPointerCapture(pending.id)) scene.value.releasePointerCapture(pending.id);
    hold.end(); pending = undefined; inspecting = false; preview.value = undefined;
    drag.value = noDrag; measuring = undefined; controls.dropPosition.value = undefined;
    controls.gesturing.value = false;
    scene.value?.removeAttribute('data-gesturing');
  }
  function inspect(element: HTMLElement | null) {
    const id = element?.closest<HTMLElement>('[data-preview-id]')?.dataset.previewId;
    const definition = id && catalog.get(id);
    if (!definition) return false;
    preview.value = { card: definition, cost: element?.dataset.cost ? Number(element.dataset.cost) : undefined };
    inspecting = true; consumed = true; controls.gesturing.value = true;
    scene.value?.setAttribute('data-gesturing', 'true');
    return true;
  }
  function down(event: PointerEvent) {
    if (!scene.value || !event.isPrimary || pending || settingsOpen.value) return;
    consumed = false; cardContext = false;
    const element = controlElement(event.target);
    if (event.button === 2) {
      if (inspect(element)) {
        cardContext = true;
        pending = { id: event.pointerId, x: event.clientX, y: event.clientY, element };
        event.preventDefault();
      }
      return;
    }
    if (event.button !== 0 || (event.target as Element).closest('.game-overlay')) return;
    pending = { id: event.pointerId, x: event.clientX, y: event.clientY, input: controlInput(element), element };
    hold.start(event.pointerType);
  }
  function move(event: PointerEvent) {
    if (!scene.value) return;
    const rect = scene.value.getBoundingClientRect();
    point.value = scenePoint(event.clientX, event.clientY, rect.left, rect.top, rect.width / scene.value.clientWidth);
    if (!pending || pending.id !== event.pointerId || inspecting) return;
    if (!crossedDragThreshold(pending, { x: event.clientX, y: event.clientY }) && drag.value.kind === 'idle') return;
    clearTimer(); consumed = true;
    if (drag.value.kind === 'idle') {
      if (controls.isBlocked.value || preplacement.value && !preplacement.value.landed) return;
      measuring = geometry(scene.value);
      const selected = controls.selection.value;
      drag.value = selected.kind === 'card' && selected.position !== undefined
        ? { kind: 'dragging', selection: selected }
        : pending.input ? beginDrag(pending.input, controls.presentedActions.value) : noDrag;
      if (drag.value.kind === 'idle') return;
      controls.apply({ selection: drag.value.selection });
      const source = selected.kind === 'card' && selected.position !== undefined
        ? undefined : pending.element;
      if (source) origin.value = measuring.center(source);
      if (drag.value.selection.kind === 'card' && drag.value.selection.position === undefined) {
        const hero = scene.value.querySelector('.side-player .hero-character');
        if (hero) origin.value = measuring.center(hero);
      }
      scene.value.setPointerCapture(event.pointerId);
      controls.gesturing.value = true;
      scene.value.setAttribute('data-gesturing', 'true');
    }
    const zone = measuring!.zone(event.clientX, event.clientY);
    const positions = controls.available.value.positions;
    controls.dropPosition.value = zone.kind === 'board' && positions.includes(zone.position) ? zone.position : undefined;
    if (event.cancelable) event.preventDefault();
  }
  function up(event: PointerEvent) {
    if (settingsOpen.value) { consumed = true; cancel(); return; }
    if (!pending || pending.id !== event.pointerId) return;
    if (drag.value.kind === 'dragging' && measuring) {
      const zone = measuring.zone(event.clientX, event.clientY);
      const result = dropDrag(drag.value, zone, controls.presentedActions.value);
      if (zone.kind === 'board' && result.selection.kind === 'card') origin.value = measuring.positionPoint(zone.position);
      controls.apply(result, measuring.point(event.clientX, event.clientY));
    }
    if (scene.value?.hasPointerCapture(event.pointerId)) scene.value.releasePointerCapture(event.pointerId);
    reset();
  }
  function cancel() {
    controls.cancelSelection();
    reset();
  }
  function click(event: MouseEvent) {
    if (settingsOpen.value) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    if (event.button !== 0) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    if (consumed && event.detail !== 0) { event.preventDefault(); event.stopImmediatePropagation(); consumed = false; return; }
    const input = controlInput(controlElement(event.target));
    if (input?.kind === 'position' && scene.value) origin.value = geometry(scene.value).positionPoint(input.position);
  }
  function context(event: MouseEvent) {
    event.preventDefault();
    if (!cardContext && !controlElement(event.target)?.closest('[data-preview-id]')) controls.input({ kind: 'cancel' });
  }
  function key(event: KeyboardEvent) { if (event.key === 'Escape') cancel(); }
  watch([match, viewer, controls.isBlocked, settingsOpen], () => {
    if (settingsOpen.value) consumed = true;
    cancel();
  }, { flush: 'sync' });
  onMounted(() => {
    scene.value?.addEventListener('pointerdown', down, true);
    scene.value?.addEventListener('click', click, true);
    scene.value?.addEventListener('contextmenu', context);
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('blur', cancel);
    window.addEventListener('resize', cancel);
    window.addEventListener('keydown', key);
  });
  onBeforeUnmount(() => {
    cancel();
    scene.value?.removeEventListener('pointerdown', down, true);
    scene.value?.removeEventListener('click', click, true);
    scene.value?.removeEventListener('contextmenu', context);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    window.removeEventListener('blur', cancel);
    window.removeEventListener('resize', cancel);
    window.removeEventListener('keydown', key);
  });
  return { point, origin, preview, ghost, ghostCost, arrow, drag };
}
