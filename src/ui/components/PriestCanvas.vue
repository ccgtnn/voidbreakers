<script setup lang="ts">
import { computed, inject } from 'vue';
import { animationStep, animationCompletedSteps } from '../game/store';
import { characterKey } from '../game/animationQueue';
import { priestProjectilePresetKey } from '../game/projectileAppearance';
import { DEFAULT_PROJECTILE_PRESET } from '../game/priestProjectilePreset';
const preset = inject(priestProjectilePresetKey, computed(() => DEFAULT_PROJECTILE_PRESET));
const source = computed(() => {
  const step = animationStep.value;
  const previous = animationCompletedSteps.value.at(-1);
  const projectile = step?.kind === 'projectile' ? step : previous?.kind === 'projectile' ? previous : undefined;
  return projectile?.items.find(item => item.kind === 'projectile');
});
</script>
<template>
  <canvas v-if="source?.kind === 'projectile'" class="priest-canvas" aria-hidden="true" :projectile-preset.prop.camel="preset"
    :data-player="source.event.player" :data-target="characterKey(source.event.target!)"
    :data-seed="source.event.card.instanceId" :data-phase="animationStep?.kind === 'projectile' ? 'flight' : 'contact'" />
</template>
<style>
.priest-canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
</style>
