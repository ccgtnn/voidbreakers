<script setup lang="ts">
import { computed } from 'vue';
import { animationStep } from '../game/store';
const wave = computed(() => animationStep.value?.items.find(item => item.kind === 'wave'));
</script>
<template>
  <canvas v-if="wave?.kind === 'wave'" class="priest-canvas" aria-hidden="true"
    :data-player="wave.event.player" :data-seed="wave.event.card.instanceId" data-phase="wave" />
</template>
<style>
.priest-canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
</style>
