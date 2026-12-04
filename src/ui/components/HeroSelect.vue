<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { heroes } from '../../content/index';
import { describeCard, type CardClass } from '../../effects/index';
import { classColor } from '../cards/presentation';
import { catalog } from '../game/catalog';
import { getStarterDeck, type MatchPicks } from '../game/heroSelection';
import type { MatchMode } from '../game/store';
import CardArt from './CardArt.vue';

const props = defineProps<{ mode: MatchMode; previous: MatchPicks | undefined }>();
const emit = defineEmits<{ start: [picks: MatchPicks]; back: [] }>();
const classNames: Record<CardClass, string> = {
  warrior: 'Воин', mage: 'Маг', paladin: 'Паладин', hunter: 'Охотник', priest: 'Жрец', neutral: 'Нейтральный',
};
const options = heroes.map(hero => {
  const power = catalog.get(hero.powerCardId)!;
  return { hero, power, deck: getStarterDeck(hero.id), text: describeCard(power, id => catalog.get(id)) };
});
const player = ref(props.previous?.player ?? '');
const opponent = ref(props.previous?.opponent ?? '');
const second = ref(false);
const heading = ref<HTMLHeadingElement>();
const selected = computed({
  get: () => second.value ? opponent.value : player.value,
  set: (id: string) => {
    if (second.value) opponent.value = id;
    else player.value = id;
  },
});
const firstStep = computed(() => props.mode === 'hot-seat' && !second.value);

async function showStep(next: boolean) {
  second.value = next;
  await nextTick();
  heading.value?.focus();
}
function back() {
  if (second.value) void showStep(false);
  else emit('back');
}
function advance() {
  if (!selected.value) return;
  if (firstStep.value) void showStep(true);
  else emit('start', { player: player.value, opponent: opponent.value || null });
}
</script>

<template>
  <main class="game-overlay hero-select" aria-labelledby="hero-select-title">
    <h1 id="hero-select-title" ref="heading" tabindex="-1">
      {{ mode === 'bot' ? 'Выберите героя' : second ? 'Игрок 2 выбирает' : 'Игрок 1 выбирает' }}
    </h1>
    <div class="hero-select-roster" role="group" aria-labelledby="hero-select-title">
      <button v-for="{ hero, power, deck, text } in options" :key="hero.id" class="hero-select-card"
        :class="`class-${classColor(hero)}`" type="button" :aria-pressed="selected === hero.id"
        :disabled="!deck" @click="selected = hero.id">
        <CardArt class="hero-select-art" :card-id="hero.id" />
        <strong>{{ hero.name }}</strong>
        <span class="hero-select-class">{{ classNames[hero.class] }}</span>
        <strong>{{ power.name }} · {{ power.cost }} маны</strong>
        <span>{{ text }}</span>
        <span v-if="deck" class="hero-select-deck">Колода «{{ deck.name }}»</span>
      </button>
    </div>
    <footer class="hero-select-controls">
      <label v-if="mode === 'bot'" class="hero-select-controls">
        Соперник
        <select v-model="opponent">
          <option value="">Случайный</option>
          <option v-for="{ hero, deck } in options" :key="hero.id" :value="hero.id" :disabled="!deck">{{ hero.name }}</option>
        </select>
      </label>
      <div class="hero-select-controls">
        <button type="button" @click="back">Назад</button>
        <button type="button" :disabled="!selected" @click="advance">{{ firstStep ? 'Далее' : 'Начать бой' }}</button>
      </div>
    </footer>
  </main>
</template>

<style src="../styles/hero-select.css" />
