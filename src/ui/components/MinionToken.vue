<script setup lang="ts">
import { groupSpeed } from '../game/animationSpeed';
import { animationSpeeds } from '../game/store';
import { speedDuration } from '../game/animationTiming';
import { ANIMATION_MS } from '../game/animationQueue';
import { computed } from 'vue';
import type { CardDef } from '../../effects/index';
import { classColor } from '../cards/presentation';
import CardArt from './CardArt.vue';
import StatBadge from './StatBadge.vue';
const props = defineProps<{
  card: CardDef;
  attack?: number;
  health?: number;
  overlayHealth?: number;
  taunt?: boolean;
  divineShield?: boolean;
  frozen?: boolean;
  stealth?: boolean;
  canAttack?: boolean;
  sleeping?: boolean;
  legendary?: boolean;
  damaged?: boolean;
}>();
const isLegendary = computed(() => props.legendary ?? props.card.rarity === 'legendary');
const stateLabel = computed(() => [
  props.taunt && 'провокация', props.divineShield && 'божественный щит',
  props.frozen && 'заморожено', props.stealth && 'маскировка',
  props.canAttack && 'может атаковать', isLegendary.value && 'легендарное',
  props.damaged && 'ранено',
].filter(Boolean).join(', '));
</script>

<template>
  <figure class="minion-token" :class="`class-${classColor(card)}`"
    :aria-label="`${card.name}${stateLabel ? `: ${stateLabel}` : ''}`">
    <div class="token-appearance" :class="{ 'is-stealthed': stealth }">
      <div v-if="canAttack" class="token-ready" aria-hidden="true" />
      <div class="token-frame"><CardArt :card-id="card.id" /></div>
      <div v-if="stealth" class="token-smoke" aria-hidden="true" />
      <div v-if="frozen" class="token-ice" aria-hidden="true" />
      <div v-if="taunt" class="token-bastion" aria-hidden="true" />
      <div v-if="divineShield" class="token-shield" aria-hidden="true" />
      <span v-if="isLegendary" class="legendary-crown" aria-hidden="true" />
    </div>
    <span v-if="sleeping" class="token-sleep" :style="{ '--sleep-ms': `${speedDuration(ANIMATION_MS.sleep, groupSpeed(animationSpeeds, 'service'))}ms` }" aria-hidden="true"><i>Z</i><i>z</i><i>z</i></span>
    <StatBadge kind="attack" :value="attack ?? card.attack ?? 0" :base="card.attack ?? 0" />
    <StatBadge kind="health" :value="health ?? card.health ?? 0" :base="card.health ?? 0"
      v-bind="overlayHealth === undefined ? {} : { overlay: overlayHealth }" :damaged="damaged ?? false" />
  </figure>
</template>

<style src="../styles/minion-token.css" />
