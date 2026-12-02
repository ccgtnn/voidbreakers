<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import type { CardDef } from '../../effects/index';
import type { handCard } from '../game/selectors';
import { useControls } from '../game/controls';
import CardView from './CardView.vue';
import { createHandPress } from '../game/handPress';
defineProps<{ side: 'enemy' | 'player'; cards: ReturnType<typeof handCard>[]; count: number }>();
const { selection, input } = useControls();
let openLongPreview = () => {};
const press = createHandPress(() => openLongPreview(), closePreview);
let pressPoint: { x: number; y: number } | undefined;
function stopPress() { press.cancelTimer(); pressPoint = undefined; }
function startPress(card: CardDef, event: PointerEvent, cost: number) {
  if (event.pointerType === 'mouse') return;
  stopPress();
  pressPoint = { x: event.clientX, y: event.clientY };
  const target = event.currentTarget;
  openLongPreview = () => showPreview(card, { currentTarget: target } as FocusEvent, cost);
  press.start();
}
function movePress(event: PointerEvent) {
  if (pressPoint && Math.hypot(event.clientX - pressPoint.x, event.clientY - pressPoint.y) > 12) stopPress();
}
function choose(instanceId: number) {
  stopPress();
  if (!press.choose()) return;
  closePreview();
  input({ kind: 'card', instanceId });
}
const previewCard = ref<CardDef>();
const previewCost = ref(0);
const previewStyle = ref<Record<string, string>>({});
const row = ref<HTMLElement>();

function showPreview(card: CardDef, event: MouseEvent | FocusEvent, cost: number) {
  const target = event.currentTarget as HTMLElement;
  const rect = target.getBoundingClientRect();
  const styles = getComputedStyle(target);
  const width = parseFloat(styles.getPropertyValue('--card-width-logical'));
  const height = parseFloat(styles.getPropertyValue('--card-height-logical'));
  const gap = parseFloat(styles.getPropertyValue('--preview-gap'));
  // Try beside the hand card, then keep the complete preview and its badges on screen.
  const sideX = rect.right + gap + width + gap <= window.innerWidth
    ? rect.right + gap : rect.left - gap - width;
  const x = Math.max(gap, Math.min(sideX, window.innerWidth - width - gap));
  const y = Math.max(gap, Math.min(rect.top, window.innerHeight - height - gap));
  previewStyle.value = { '--preview-x': `${x}px`, '--preview-y': `${y}px` };
  previewCard.value = card;
  previewCost.value = cost;
}
function closePreview() { previewCard.value = undefined; }
function leaveHand() {
  if (!press.isPinned() && !row.value?.contains(document.activeElement)) closePreview();
}
function blurPreview() { if (!press.isPinned()) closePreview(); }
function escapePreview(event: KeyboardEvent) { if (event.key === 'Escape') press.dismiss(); }
let consumingClick = false;
function outsidePress(event: PointerEvent) {
  // A cancelled gesture may produce no click; never swallow the next gesture.
  if (consumingClick) window.removeEventListener('click', consumeClick, true);
  consumingClick = false;
  if (!press.isPinned() || row.value?.contains(event.target as Node)) return;
  press.dismiss();
  event.preventDefault();
  event.stopImmediatePropagation();
  // Consume the click generated after this pointer gesture as well.
  consumingClick = true;
  window.addEventListener('click', consumeClick, { capture: true, once: true });
}
function consumeClick(event: MouseEvent) {
  consumingClick = false;
  event.preventDefault(); event.stopImmediatePropagation();
}
function endPress() { stopPress(); press.end(); }
onMounted(() => {
  window.addEventListener('resize', press.dismiss);
  window.addEventListener('keydown', escapePreview);
  window.addEventListener('pointerdown', outsidePress, true);
  window.addEventListener('pointerup', endPress);
  window.addEventListener('pointercancel', endPress);
  window.addEventListener('contextmenu', endPress);
});
onBeforeUnmount(() => {
  stopPress();
  window.removeEventListener('resize', press.dismiss);
  window.removeEventListener('keydown', escapePreview);
  window.removeEventListener('pointerdown', outsidePress, true);
  window.removeEventListener('pointerup', endPress);
  window.removeEventListener('pointercancel', endPress);
  window.removeEventListener('contextmenu', endPress);
  window.removeEventListener('click', consumeClick, true);
});
</script>

<template>
  <div ref="row" class="hand-row" :class="`side-${side}`"
    :aria-label="side === 'player' ? 'Ваша рука' : 'Рука соперника'" @mouseleave="leaveHand">
    <template v-if="side === 'player'">
      <div v-for="entry in cards" :key="entry.instanceId" class="hand-card" :class="{ playable: entry.playable, selected: selection.kind === 'card' && selection.instanceId === entry.instanceId }" tabindex="0" role="button"
        @click.stop="choose(entry.instanceId)" @keydown.enter.prevent="choose(entry.instanceId)" @keydown.space.prevent="choose(entry.instanceId)"
        @pointerdown="startPress(entry.card, $event, entry.cost)" @pointermove="movePress"
        @pointerup="endPress" @pointercancel="endPress" @contextmenu="endPress"
        :aria-label="entry.card.name" @pointerenter="$event.pointerType === 'mouse' && showPreview(entry.card, $event, entry.cost)"
        @focus="($event.currentTarget as HTMLElement).matches(':focus-visible') && showPreview(entry.card, $event, entry.cost)" @blur="blurPreview">
        <CardView :card="entry.card" :cost="entry.cost" />
      </div>
    </template>
    <template v-else>
      <div v-for="card in count" :key="card" class="card-back" aria-hidden="true"><span /></div>
    </template>
  </div>
  <Teleport to="body">
    <div v-if="previewCard" class="hand-preview" :style="previewStyle" aria-hidden="true">
      <CardView :card="previewCard" :cost="previewCost" />
    </div>
  </Teleport>
</template>

<style src="../styles/hand-row.css" />
