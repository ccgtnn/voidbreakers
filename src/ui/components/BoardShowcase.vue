<script setup lang="ts">
import { showcaseEnemy, showcasePlayer } from '../cards/showcase';
import MinionToken from './MinionToken.vue';
</script>

<template>
  <section class="board-row board-enemy" aria-label="Существа соперника — витрина">
    <MinionToken v-for="entry in showcaseEnemy" :key="entry.card.id" v-bind="entry" />
  </section>
  <section class="board-row board-player" aria-label="Ваши существа — витрина">
    <MinionToken v-for="entry in showcasePlayer" :key="entry.card.id" v-bind="entry" />
  </section>
</template>

<style src="../styles/board-showcase.css" />
