<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { CardDef } from '../../effects/index';
import { catalog } from '../game/catalog';
import { heroes, shownViewer as viewer } from '../game/store';
import { historyLabel, type HistoryEntry } from '../game/history';
import { useHistory } from '../game/useHistory';
import CardArt from './CardArt.vue';
import CardView from './CardView.vue';

const history = useHistory();
const panel = ref<HTMLElement>();
const capacity = ref(0);
const visible = computed(() => history.value.slice(0, capacity.value));
const selected = ref<number>();
const entry = computed(() => visible.value.find(e => e.id === selected.value));
function definition(id: string): CardDef | undefined {
  const hero = heroes.find(h => h.id === id);
  return catalog.get(id) ?? (hero ? { ...catalog.get(hero.powerCardId)!, id, name: hero.name,
    type: 'spell', cost: 0, abilities: [] } : undefined);
}
const card = computed(() => entry.value && definition(entry.value.cardId));
const title = (e: HistoryEntry) => e.kind === 'secret' ? historyLabel(e)
  : `${historyLabel(e)}: ${definition(e.cardId)?.name ?? e.cardId}`;
const symbol = (e: HistoryEntry) => e.kind === 'attack' ? '⚔' : e.kind === 'heroPower' ? '✦'
  : e.kind === 'discover' ? e.auto ? '🎲' : '✧' : e.kind === 'secret' ? '?' : '';
function hover(event: PointerEvent, id: number) { if (event.pointerType === 'mouse') selected.value = id; }
function leave(event: PointerEvent) { if (event.pointerType === 'mouse') selected.value = undefined; }
function measure() {
  if (!panel.value) return;
  const style = getComputedStyle(panel.value);
  const size = parseFloat(style.width) - parseFloat(style.getPropertyValue('--history-inset'));
  const gap = parseFloat(style.getPropertyValue('--history-gap'));
  const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
  capacity.value = Math.max(0, Math.floor((panel.value.clientHeight - padding + gap) / (size + gap)));
}
function outside(event: PointerEvent) {
  if (!panel.value?.contains(event.target as Node)) selected.value = undefined;
}
function escape(event: KeyboardEvent) { if (event.key === 'Escape') selected.value = undefined; }
watch(visible, entries => { if (!entries.some(e => e.id === selected.value)) selected.value = undefined; });
let observer: ResizeObserver | undefined;
onMounted(() => {
  observer = new ResizeObserver(measure);
  if (panel.value) observer.observe(panel.value);
  measure();
  document.addEventListener('pointerdown', outside);
  document.addEventListener('keydown', escape);
});
onBeforeUnmount(() => {
  observer?.disconnect();
  document.removeEventListener('pointerdown', outside);
  document.removeEventListener('keydown', escape);
});
</script>

<template>
  <aside ref="panel" @dragstart.prevent class="turn-log" aria-label="История ходов" @pointerleave="leave">
    <button v-for="item in visible" :key="item.id" class="history-icon" type="button"
      :class="{ mine: item.player === viewer }" :aria-label="title(item)" :aria-expanded="selected === item.id"
      @pointerenter="hover($event, item.id)"
      @focus="($event.currentTarget as HTMLElement).matches(':focus-visible') && (selected = item.id)" @blur="selected = undefined" @click="selected = item.id">
      <CardArt v-if="item.kind !== 'secret'" :card-id="item.cardId" />
      <span v-if="symbol(item)" class="history-symbol" aria-hidden="true">{{ symbol(item) }}</span>
    </button>
    <div v-if="entry && card" class="history-preview" role="region" :aria-label="title(entry)">
      <strong>{{ historyLabel(entry) }}</strong>
      <CardView :card="card" />
      <div v-if="entry.targetCardId" class="history-target">
        <span aria-hidden="true">→</span>
        <div class="history-target-art"><CardArt :card-id="entry.targetCardId" /></div>
        <span>{{ definition(entry.targetCardId)?.name }}</span>
      </div>
      <ul v-if="entry.outcomes.length"><li v-for="outcome in entry.outcomes" :key="outcome">{{ outcome }}</li></ul>
    </div>
  </aside>
</template>

<style src="../styles/history.css" />
