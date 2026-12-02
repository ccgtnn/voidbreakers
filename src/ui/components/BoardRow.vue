<script setup lang="ts">
import type { boardMinion } from '../game/selectors';
import MinionToken from './MinionToken.vue';
defineProps<{ side: 'enemy' | 'player'; minions: ReturnType<typeof boardMinion>[] }>();
</script>

<template>
  <section class="board-row" :class="`board-${side}`"
    :aria-label="side === 'player' ? 'Ваши существа' : 'Существа соперника'">
    <MinionToken v-for="entry in minions" :key="entry.instanceId" v-bind="entry" />
  </section>
</template>

<style src="../styles/board-row.css" />
