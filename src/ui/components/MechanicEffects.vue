<script setup lang="ts">
import { computed } from 'vue';
import { animationStep, animationCompletedSteps, animationArrived, heroes, shown, shownViewer } from '../game/store';
import { isFaceUpDraw } from '../game/handPresentation';
import { catalog } from '../game/catalog';
import CardView from './CardView.vue';
import WaveEffect from './WaveEffect.vue';
import ProjectileEffect from './ProjectileEffect.vue';
import PriestWaveCanvas from './PriestWaveCanvas.vue';
import PriestCanvas from './PriestCanvas.vue';
import { priestProjectileSource } from '../game/priestProjectilePresentation';
import { WAVE_APPEARANCES, PROJECTILE_APPEARANCES } from '../game/vfx';
import { classColor } from '../cards/presentation';
import CardArt from './CardArt.vue';
const priestProjectile = computed(() => priestProjectileSource(animationStep.value, animationCompletedSteps.value));
const discharge = computed(() => animationStep.value?.items.some(item => item.kind === 'wave'
  && WAVE_APPEARANCES[item.event.card.cardId] === 'priest-discharge'));
const effects = computed(() => (animationStep.value?.items ?? []).map((item, index) => ({ item, index }))
  .filter(({ item }) => !(item.kind === 'projectile' && PROJECTILE_APPEARANCES[item.event.card.cardId] === 'priest-ray')
    && !(item.kind === 'wave' && discharge.value)
    && !animationArrived.value.includes(item)
    && !['attack', 'impact', 'death', 'summon', 'power', 'castShow', 'armorHit', 'battlecryAim'].includes(item.kind)));
</script>
<template>
  <PriestWaveCanvas v-if="discharge" />
  <PriestCanvas v-if="priestProjectile" />
  <template v-for="{ item, index } in effects" :key="`${animationStep?.kind}-${index}`">
    <div :data-mechanic="index" class="mechanic-effect" :class="[`mechanic-${item.kind}`, 'element' in item ? `element-${item.element}` : '',
      (item.kind === 'projectile' || item.kind === 'wave') ? `class-${classColor(heroes[item.event.player])}` : '',
      { 'side-player': 'player' in item.event && item.event.player === shownViewer,
        'side-enemy': 'player' in item.event && item.event.player !== shownViewer }]" aria-hidden="true">
      <template v-if="item.kind === 'draw' || item.kind === 'burn'">
        <CardView v-if="isFaceUpDraw(item.event.player, shownViewer, shown.turn) && catalog.has(item.event.card.cardId)" :card="catalog.get(item.event.card.cardId)!" />
        <div v-else class="card-back"><span /></div>
      </template>
      <span v-if="item.kind === 'burn'" class="mechanic-burn-flash" />
      <WaveEffect v-if="item.kind === 'wave'" :players="item.players" />
      <span v-if="item.kind === 'armor'" class="mechanic-armor-symbol">⬟</span>
      <ProjectileEffect v-if="item.kind === 'projectile'" />
      <template v-else-if="animationStep?.kind !== 'wave'"><i v-for="shard in 6" :key="shard" class="mechanic-shard"><CardArt v-if="item.kind === 'weaponBreak'" :card-id="item.event.cardId" /></i></template>
    </div>
  </template>
</template>
<style src="../styles/mechanics.css" />

<style src="../styles/spell-vfx.css" />
