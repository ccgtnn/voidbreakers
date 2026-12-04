<script setup lang="ts">
import { animationBusy, animationCompleted, animationStep, botHandIntent, animationEvents } from '../game/store';
import { drawnCards, playedHandIds } from '../game/handPresentation';
import { handCard as projectCard } from '../game/selectors';
import type { PlayerId } from '../../engine/index';
import { computed } from 'vue';
import type { handCard } from '../game/selectors';
import { useControls } from '../game/controls';
import CardView from './CardView.vue';
const props = defineProps<{ side: 'enemy' | 'player'; cards: ReturnType<typeof handCard>[]; count: number; playerId: PlayerId }>();
const arrivals = computed(() => drawnCards(props.playerId, animationCompleted.value));
const played = computed(() => playedHandIds(props.playerId, [...animationCompleted.value, ...(animationStep.value?.items ?? [])], animationBusy.value ? animationEvents.value : []));
const visibleCards = computed(() => [...props.cards, ...arrivals.value.filter(c => !props.cards.some(p => p.instanceId === c.instanceId)).map(c => projectCard(c, []))].filter(c => !played.value.has(c.instanceId)));
const visibleCount = computed(() => Math.max(0, props.count + arrivals.value.length - played.value.size));
const { selection, input } = useControls();
function choose(instanceId: number, button = 0) {
  input({ kind: 'card', instanceId }, button);
}
</script>

<template>
  <div :data-hand="playerId" @dragstart.prevent class="hand-row" :class="`side-${side}`"
    :aria-label="side === 'player' ? 'Ваша рука' : 'Рука соперника'">
    <template v-if="side === 'player'">
      <div v-for="entry in visibleCards" :key="entry.instanceId" class="hand-card" :class="{ playable: entry.playable, selected: entry.playable && selection.kind === 'card' && selection.instanceId === entry.instanceId }" tabindex="0" role="button"
        @click.stop="choose(entry.instanceId, $event.button)" @keydown.enter.prevent="choose(entry.instanceId)" @keydown.space.prevent="choose(entry.instanceId)"
        :data-hand-card="entry.instanceId" :data-preview-id="entry.card.id" :data-cost="entry.cost"
        :data-input="JSON.stringify({ kind: 'card', instanceId: entry.instanceId })"
        :aria-label="entry.card.name">
        <CardView :card="entry.card" :cost="entry.cost" />
      </div>
    </template>
    <template v-else>
      <div v-for="card in visibleCount" :key="card" class="card-back" :class="{ 'bot-touched': botHandIntent?.player === playerId && botHandIntent.position === card - 1 }" aria-hidden="true"><span /></div>
    </template>
  </div>

</template>

<style src="../styles/hand-row.css" />
