<script setup lang="ts">
import { computed } from 'vue';
import { animationItems, animationStep, animationArrived } from '../game/store';
import { catalog } from '../game/catalog';
import CardView from './CardView.vue';
const effects = computed(() => (animationStep.value?.items ?? []).map((item, index) => ({ item, index }))
  .filter(({ item }) => !animationArrived.value.includes(item) && (item.kind === 'castShow' || item.kind === 'armorHit' || item.kind === 'summon' && item.played)));
</script>
<template>
  <template v-for="{ item, index } in effects" :key="index">
    <div :data-cast="index" class="cast-effect" :class="[`cast-${item.kind}`,
      { 'impact-wave': animationStep?.kind === 'wave', 'cast-large': item.kind === 'castShow' && item.large, 'armor-shattered': item.kind === 'armorHit' && item.shattered }]" aria-hidden="true">
      <CardView v-if="item.kind === 'castShow' && catalog.has(item.event.card.cardId)" :card="catalog.get(item.event.card.cardId)!" />
      <CardView v-if="item.kind === 'summon' && catalog.has(item.event.cardId)" :card="catalog.get(item.event.cardId)!" />
      <template v-if="item.kind === 'armorHit'">
        <span class="armor-crack">⬟</span><strong v-if="animationStep?.kind !== 'wave' || animationItems.includes(item)" class="damage-splat armor-splat">−{{ item.amount }}</strong>
        <i v-for="shard in animationStep?.kind === 'wave' ? 0 : 6" :key="shard" class="armor-shard" />
      </template>
    </div>
    <div v-if="item.kind === 'summon'" :data-landing="index" class="landing-burst"
      :class="{ 'landing-legendary': item.entrance === 'legendary' }" aria-hidden="true">
      <i class="landing-dust" /><i class="landing-flash" /><i v-for="spark in 8" :key="spark" class="landing-spark" />
    </div>
  </template>
</template>
<style src="../styles/cast-vfx.css" />
