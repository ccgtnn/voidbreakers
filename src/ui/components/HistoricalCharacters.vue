<script setup lang="ts">
import { computed } from 'vue';
import { match, shown, shownViewer, animationAfter, animationCompleted, animationStep } from '../game/store';
import { historicalCharacters } from '../game/historicalCharacters';
import { impactClasses, impactDisplay } from '../game/animationView';
import MinionToken from './MinionToken.vue';
import CharacterNumbers from './CharacterNumbers.vue';
const ghosts = computed(() => historicalCharacters(shown.value, animationAfter.value, match.value,
  animationCompleted.value, animationStep.value?.items ?? []));
</script>
<template>
  <div v-for="ghost in ghosts" :key="ghost.key" data-historical-character inert class="historical-character"
    :class="[ghost.player === shownViewer ? 'historical-player' : 'historical-enemy', { 'historical-current': !ghost.missing }]" aria-hidden="true"
    :style="{ '--historical-slot': ghost.position - (ghost.count - 1) / 2 }">
    <div :data-character="ghost.missing ? ghost.key : undefined" :data-historical-key="ghost.key" class="historical-body" :class="impactClasses(ghost.ref)">
      <MinionToken v-bind="ghost.entry" :overlay-health="impactDisplay(ghost.ref)?.health" />
      <CharacterNumbers :character="ghost.ref" />
    </div>
  </div>
</template>
<style src="../styles/historical.css" />
