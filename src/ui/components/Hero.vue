<script setup lang="ts">
import { computed } from 'vue';
import { type PlayerState } from '../../engine/index';
import type { HeroDef } from '../../content/index';
import { artUrl } from '../cards/presentation';
import { heroDetails } from '../game/view';
import CardArt from './CardArt.vue';
import Slot from './Slot.vue';
const props = defineProps<{ side: 'enemy' | 'player'; player: PlayerState; hero: HeroDef }>();
const details = computed(() => heroDetails(props.player));
</script>

<template>
  <div class="hero-group" :class="`side-${side}`">
    <Slot kind="weapon">
      <template v-if="details.weapon">
        <CardArt :card-id="details.weapon.cardId" />
        <strong class="slot-stats">⚔ {{ details.weapon.attack }} ·
          {{ details.weapon.durability }} ◆</strong>
      </template>
    </Slot>
    <img class="hero-portrait" v-bind="{ src: artUrl(hero.id) }" :alt="hero.name">
    <strong class="hero-health" :aria-label="`Здоровье: ${details.health}`">
      {{ details.health }}
      <span v-if="details.armor > 0" class="hero-armor">🛡 {{ details.armor }}</span>
    </strong>
    <Slot kind="power" :class="{ 'power-dim': details.powerDim }">
      <template v-if="details.power">
        <CardArt :card-id="details.power.id" :symbol="'✦'" />
        <strong class="slot-stats" :title="details.power.name">{{ details.cost }} ◈</strong>
      </template>
    </Slot>
  </div>
</template>

<style src="../styles/hero.css" />
