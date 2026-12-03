<script setup lang="ts">
import { computed } from 'vue';
import { animationStep, heroes } from '../game/store';
import { catalog } from '../game/catalog';
import { artUrl } from '../cards/presentation';
import CardView from './CardView.vue';
const data = computed(() => animationStep.value?.structure);
const flight = computed(() => ['coinToss', 'coinFly', 'discoverAuto', 'discoverFly'].includes(animationStep.value?.kind ?? ''));
const fractures = computed(() => ['heroCrack', 'heroShatter'].includes(animationStep.value?.kind ?? '') ? data.value?.losers ?? [] : []);
</script>
<template>
  <template v-if="data">
    <div v-if="flight" data-structure-flight class="structure-flight" :class="{ 'structure-auto-flash': animationStep?.kind === 'discoverAuto' }">
      <span v-if="animationStep?.kind === 'coinToss'" class="structure-coin">✦</span>
      <div class="structure-flight-card">
        <CardView v-if="data.faceUp && catalog.has(data.cards[0]!.cardId)" :card="catalog.get(data.cards[0]!.cardId)!" />
        <div v-else class="card-back"><span /></div>
      </div>
    </div>
    <div v-for="player in fractures" :key="player" :data-hero-fracture="player" class="hero-fracture">
      <template v-if="animationStep?.kind === 'heroCrack'">
        <i v-for="ray in 8" :key="ray" class="hero-crack-ray" />
      </template>
      <template v-else>
        <span v-for="fragment in 8" :key="fragment" class="hero-fragment"><img v-bind="{ src: artUrl(heroes[player]!.id) }" alt=""></span>
      </template>
    </div>
  </template>
</template>
<style src="../styles/structure.css" />
