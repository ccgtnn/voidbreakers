<script setup lang="ts">
import { computed } from 'vue';
import { animationStep } from '../game/store';
import { catalog } from '../game/catalog';
import CardView from './CardView.vue';
import EffectChoice from './EffectChoice.vue';
const data = computed(() => animationStep.value?.structure);
const count = computed(() => data.value?.branches?.length ?? data.value?.cards.length ?? 0);
</script>
<template>
  <div v-if="data?.choice" data-historical-choice inert class="historical-choice game-overlay choice-overlay structure-choice"
    :class="{ 'discover-overlay': data.choice !== 'mulligan' }" aria-hidden="true"
    :style="{ '--choice-count': Math.max(1, count) }">
    <div class="mulligan-hand">
      <div v-for="index in count" :key="index" :data-choice-card="index - 1" class="mulligan-card"
        :style="{ '--choice-fan': index - 1 - (count - 1) / 2 }">
        <EffectChoice v-if="data.branches?.[index - 1]" :branch="data.branches[index - 1]!" />
        <CardView v-else-if="data.faceUp && catalog.has(data.cards[index - 1]!.cardId)" :card="catalog.get(data.cards[index - 1]!.cardId)!" />
        <div v-else class="card-back"><span /></div>
      </div>
    </div>
  </div>
</template>
