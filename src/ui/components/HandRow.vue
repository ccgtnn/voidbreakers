<script setup lang="ts">
import { animationCompleted } from '../game/store';
import { drawnCards } from '../game/handPresentation';
import { handCard as projectCard } from '../game/selectors';
import type { PlayerId } from '../../engine/index';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import type { CardDef } from '../../effects/index';
import type { handCard } from '../game/selectors';
import { useControls } from '../game/controls';
import CardView from './CardView.vue';
const props = defineProps<{ side: 'enemy' | 'player'; cards: ReturnType<typeof handCard>[]; count: number; playerId: PlayerId }>();
const arrivals = computed(() => drawnCards(props.playerId, animationCompleted.value));
const visibleCards = computed(() => [...props.cards, ...arrivals.value.filter(c => !props.cards.some(p => p.instanceId === c.instanceId)).map(c => projectCard(c, []))]);
const visibleCount = computed(() => props.count + arrivals.value.length);
const { selection, input, gesturing } = useControls();
function choose(instanceId: number) {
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
function escapePreview(event: KeyboardEvent) { if (event.key === 'Escape') closePreview(); }
onMounted(() => {
  window.addEventListener('keydown', escapePreview);
  window.addEventListener('resize', closePreview);
});
onBeforeUnmount(() => {
  window.removeEventListener('keydown', escapePreview);
  window.removeEventListener('resize', closePreview);
});
function leaveHand() {
  if (!row.value?.contains(document.activeElement)) closePreview();
}
</script>

<template>
  <div ref="row" :data-hand="playerId" @dragstart.prevent class="hand-row" :class="`side-${side}`"
    :aria-label="side === 'player' ? 'Ваша рука' : 'Рука соперника'" @mouseleave="leaveHand">
    <template v-if="side === 'player'">
      <div v-for="entry in visibleCards" :key="entry.instanceId" class="hand-card" :class="{ playable: entry.playable, selected: selection.kind === 'card' && selection.instanceId === entry.instanceId }" tabindex="0" role="button"
        @click.stop="choose(entry.instanceId)" @keydown.enter.prevent="choose(entry.instanceId)" @keydown.space.prevent="choose(entry.instanceId)"
        @pointerdown="closePreview" :data-preview-id="entry.card.id" :data-cost="entry.cost"
        :data-input="JSON.stringify({ kind: 'card', instanceId: entry.instanceId })"
        :aria-label="entry.card.name" @pointerenter="$event.pointerType === 'mouse' && showPreview(entry.card, $event, entry.cost)"
        @focus="($event.currentTarget as HTMLElement).matches(':focus-visible') && showPreview(entry.card, $event, entry.cost)" @blur="closePreview">
        <CardView :card="entry.card" :cost="entry.cost" />
      </div>
    </template>
    <template v-else>
      <div v-for="card in visibleCount" :key="card" class="card-back" aria-hidden="true"><span /></div>
    </template>
  </div>
  <Teleport to="body">
    <div v-if="previewCard && !gesturing" class="hand-preview" :style="previewStyle" aria-hidden="true">
      <CardView :card="previewCard" :cost="previewCost" />
    </div>
  </Teleport>
</template>

<style src="../styles/hand-row.css" />
