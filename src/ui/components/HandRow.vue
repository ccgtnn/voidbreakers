<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import type { CardDef } from '../../effects/index';
import type { handCard } from '../game/selectors';
import CardView from './CardView.vue';
defineProps<{ side: 'enemy' | 'player'; cards: ReturnType<typeof handCard>[]; count: number }>();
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
  if (!row.value?.contains(document.activeElement)) closePreview();
}
onMounted(() => { window.addEventListener('resize', closePreview); });
onBeforeUnmount(() => { window.removeEventListener('resize', closePreview); });
</script>

<template>
  <div ref="row" class="hand-row" :class="`side-${side}`"
    :aria-label="side === 'player' ? 'Ваша рука' : 'Рука соперника'" @mouseleave="leaveHand">
    <template v-if="side === 'player'">
      <div v-for="entry in cards" :key="entry.instanceId" class="hand-card" :class="{ playable: entry.playable }" tabindex="0"
        :aria-label="entry.card.name" @mouseenter="showPreview(entry.card, $event, entry.cost)"
        @focus="showPreview(entry.card, $event, entry.cost)" @blur="closePreview" @keydown.esc="closePreview">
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
