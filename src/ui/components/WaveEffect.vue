<script setup lang="ts">
defineProps<{ players: number[] }>();
</script>
<template>
  <div v-for="player in players" :key="player" class="mechanic-wave-half" :data-wave-player="player">
    <span class="wave-boundary" />
    <span class="wave-front" />
    <span class="wave-flash" />
    <i v-for="particle in 6" :key="particle" class="wave-particle" />
  </div>
</template>
<style src="../styles/wave.css" />
