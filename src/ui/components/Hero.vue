<script setup lang="ts">
import { computed } from 'vue';
import { artUrl } from '../cards/presentation';
import Slot from './Slot.vue';
const props = defineProps<{ side: 'enemy' | 'player' }>();
const hero = computed(() => props.side === 'player' ? 'virgil' : 'soladris');
</script>

<template>
  <div class="hero-group" :class="`side-${side}`">
    <Slot kind="weapon" />
    <img class="hero-portrait" v-bind="{ src: artUrl(hero) }"
      :alt="side === 'player' ? 'Вергилий — ваш герой' : 'Соладрис — герой соперника'">
    <Slot kind="power" />
  </div>
</template>

<style src="../styles/hero.css" />
