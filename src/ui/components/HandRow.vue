<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import type { CardDef } from '../../effects/index';
import { showcaseHand } from '../cards/showcase';
import CardView from './CardView.vue';
defineProps<{ side: 'enemy' | 'player' }>();
const previewCard = ref<CardDef>();
const previewStyle = ref<Record<string, string>>({});
const row = ref<HTMLElement>();

function showPreview(card: CardDef, event: MouseEvent | FocusEvent) {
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
      <div v-for="card in showcaseHand" :key="card.id" class="hand-card" tabindex="0"
        :aria-label="card.name" @mouseenter="showPreview(card, $event)"
        @focus="showPreview(card, $event)" @blur="closePreview" @keydown.esc="closePreview">
        <CardView :card="card" />
      </div>
    </template>
    <template v-else>
      <div v-for="card in 7" :key="card" class="card-back" aria-hidden="true"><span /></div>
    </template>
  </div>
  <Teleport to="body">
    <div v-if="previewCard" class="hand-preview" :style="previewStyle" aria-hidden="true">
      <CardView :card="previewCard" />
    </div>
  </Teleport>
</template>

<style src="../styles/hand-row.css" />
