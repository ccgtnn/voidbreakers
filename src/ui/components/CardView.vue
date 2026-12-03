<script setup lang="ts">
import { computed } from 'vue';
import { catalog } from '../game/catalog';
import { describeCard, type CardDef } from '../../effects/index';
import { classColor } from '../cards/presentation';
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
const description = computed(() => describeCard(props.card, (id) => catalog.get(id)));
const textElement = useFitText(description);
const nameElement = useFitText(() => props.card.name);
const legendary = computed(() => props.card.rarity === 'legendary');
const rarityLabels: Record<Exclude<CardDef['rarity'], 'free'>, string> = {
  common: 'Обычная карта',
  rare: 'Редкая карта',
  epic: 'Эпическая карта',
  legendary: 'Легендарная карта',
};
</script>

<template>
  <article class="card-view" :class="[`class-${classColor(card)}`, `type-${card.type}`]"
    :aria-label="card.name">
    <div class="card-body" aria-hidden="true" />
    <div class="card-content">
      <CardArt :card-id="card.id" :symbol="card.id === 'coin' ? '◈' : '✦'" />
      <h3 ref="nameElement" class="card-name">{{ card.name }}</h3>
      <div class="card-text-panel">
        <p ref="textElement" class="card-description">{{ description }}</p>
      </div>
      <span v-if="card.rarity !== 'free'" class="card-rarity-gem" :data-rarity="card.rarity"
        role="img" :aria-label="rarityLabels[card.rarity]" />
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
