<script setup lang="ts">
import { computed } from 'vue';
import { createCatalog } from '../../content/index';
import { describeCard, type CardDef } from '../../effects/index';
import { faction } from '../cards/presentation';
import { useFitText } from '../cards/useFitText';
import CardArt from './CardArt.vue';
import StatBadge from './StatBadge.vue';

const props = defineProps<{
  card: CardDef;
  cost?: number;
  attack?: number;
  health?: number;
  durability?: number;
}>();
const catalog = createCatalog();
const description = computed(() => describeCard(props.card, (id) => catalog.get(id)));
const textElement = useFitText(description);
const nameElement = useFitText(() => props.card.name);
const legendary = computed(() => props.card.rarity === 'legendary');
</script>

<template>
  <article class="card-view" :class="[`faction-${faction(card)}`, `type-${card.type}`, { legendary }]"
    :aria-label="card.name">
    <div class="card-body" aria-hidden="true" />
    <div class="card-content">
      <CardArt :card-id="card.id" :symbol="card.id === 'coin' ? '◈' : '✦'" />
      <h3 ref="nameElement" class="card-name">{{ card.name }}</h3>
      <div class="card-text-panel">
        <p ref="textElement" class="card-description">{{ description }}</p>
      </div>
    </div>
    <span v-if="legendary" class="legendary-crown" aria-hidden="true" />
    <StatBadge kind="cost" :value="cost ?? card.cost" :base="card.cost" />
    <template v-if="card.type === 'minion' || card.type === 'weapon'">
      <StatBadge kind="attack" :value="attack ?? card.attack ?? 0" :base="card.attack ?? 0" />
      <StatBadge v-if="card.type === 'minion'" kind="health"
        :value="health ?? card.health ?? 0" :base="card.health ?? 0" />
      <StatBadge v-else kind="durability"
        :value="durability ?? card.durability ?? 0" :base="card.durability ?? 0" />
    </template>
  </article>
</template>

<style src="../styles/card-view.css" />
