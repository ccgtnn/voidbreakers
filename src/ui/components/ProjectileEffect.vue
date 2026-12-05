<script setup lang="ts">
import type { ProjectileAppearance } from '../game/projectileAppearance';
withDefaults(defineProps<{ appearance?: ProjectileAppearance }>(), { appearance: 'default' });
</script>
<template>
  <span class="projectile-charge" />
  <span class="projectile-flight">
    <i class="projectile-core" />
    <i v-for="trail in (appearance === 'priest-preview' ? 1 : 3)" :key="trail" class="projectile-trail" :style="{ '--trail-index': trail }" />
  </span>
  <span class="projectile-contact">
    <i class="projectile-ring" />
    <i v-for="particle in 4" :key="particle" class="projectile-particle" />
  </span>
</template>
<style src="../styles/projectile.css" />

<style src="../styles/priest-projectile.css" />
