<script setup lang="ts">
import { computed } from 'vue';
import type { Winner } from '../../engine/index';
import { heroes, mode, shownViewer } from '../game/store';
import { resultPresentation } from '../game/structureSteps';
const props = defineProps<{ winner: Winner; buttons: boolean }>();
defineEmits<{ restart: []; menu: [] }>();
const result = computed(() => resultPresentation(props.winner, shownViewer.value, mode.value === 'hot-seat', heroes.map(h => h!.name)));
</script>
<template>
  <div class="game-overlay match-result" :class="`result-${result.style}`" role="dialog" aria-modal="true" aria-label="Конец матча">
    <div class="result-emblem" aria-hidden="true"><span v-if="result.style === 'defeat'" class="result-shield" />
      <i v-for="spark in 8" :key="spark" class="result-spark" />
    </div>
    <h1 class="result-title" role="status">{{ result.title }}</h1>
    <div v-if="buttons" class="result-buttons">
      <button type="button" @click="$emit('restart')">Новая партия</button>
      <button type="button" @click="$emit('menu')">В меню</button>
    </div>
  </div>
</template>
