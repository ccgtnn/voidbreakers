<script setup lang="ts">
import { heroPresentation, statusPresentation } from '../game/mechanicView';
import { match, animationAfter, animationCompleted, animationItems } from '../game/store';
import { getStat, hasProperty } from '../../engine/index';
import { impactClasses, impactDisplay } from '../game/animationView';
import { characterKey } from '../game/animationQueue';
import { computed } from 'vue';
import { type PlayerId, type PlayerState } from '../../engine/index';
import type { HeroDef } from '../../content/index';
import { classColor } from '../cards/presentation';
import { useControls } from '../game/controls';
import CardArt from './CardArt.vue';
import Slot from './Slot.vue';
import CharacterNumbers from './CharacterNumbers.vue';
import StatBadge from './StatBadge.vue';
import SecretTokens from './SecretTokens.vue';
const props = defineProps<{ side: 'enemy' | 'player'; player: PlayerState; playerId: PlayerId; hero: HeroDef; concealed?: boolean }>();
const details = computed(() => ({ ...heroPresentation(props.player, props.playerId, animationAfter.value.players[props.playerId],
  animationCompleted.value, animationItems.value), cost: getStat(match.value.players[props.playerId].stats.heroPowerCost),
  ...impactDisplay(character.value) }));
const character = computed(() => ({ kind: 'hero' as const, player: props.playerId }));
const statuses = computed(() => statusPresentation({
  frozen: hasProperty(props.player.hero, 'frozen'), divineShield: hasProperty(props.player.hero, 'divineShield'),
  stealth: hasProperty(props.player.hero, 'stealth'),
}, character.value, animationCompleted.value, animationItems.value));
const { available, selection, input, characterClasses } = useControls();
const powerAvailable = computed(() => props.side === 'player' && available.value.heroPower);
</script>

<template>
  <div @dragstart.prevent class="hero-group" :class="`side-${side}`">
    <SecretTokens :player="playerId" :concealed="concealed" />
    <Slot kind="weapon" :data-weapon="playerId">
      <template v-if="details.weapon">
        <CardArt :card-id="details.weapon.cardId" />
        <StatBadge kind="attack" :value="details.weapon.attack" :base="details.weapon.baseAttack" />
        <StatBadge kind="durability" :value="details.weapon.durability" :base="details.weapon.baseDurability" />
      </template>
    </Slot>
    <button class="hero-character character-button" :class="[characterClasses(character), impactClasses(character)]" :data-character="characterKey(character)" :data-input="JSON.stringify({ kind: 'character', ref: character })" :aria-label="hero.name"
      @click.left.stop="input({ kind: 'character', ref: character })">
      <CardArt class="hero-portrait" :class="`class-${classColor(hero)}`" :card-id="hero.id" />
      <span v-if="statuses.frozen" class="token-ice" aria-hidden="true" />
      <span v-if="statuses.divineShield" class="token-shield" aria-hidden="true" />
      <span v-if="statuses.stealth" class="token-smoke" aria-hidden="true" />
      <strong v-if="details.attack > 0" class="hero-attack" :aria-label="`Атака: ${details.attack}`">{{ details.attack }}</strong>
      <strong class="hero-health" :aria-label="`Здоровье: ${details.health}`"><span>{{ details.health }}</span></strong>
      <strong v-if="details.armor > 0" class="hero-armor" :aria-label="`Броня: ${details.armor}`">{{ details.armor }}</strong>
      <CharacterNumbers :character="character" />
    </button>
    <Slot kind="power" :data-power="playerId" :class="{ 'power-dim': !powerAvailable, 'power-ready': powerAvailable,
      'selected-power': side === 'player' && selection.kind === 'heroPower' }">
      <button v-if="details.power" class="power-button" :disabled="!powerAvailable"
        :data-input="JSON.stringify({ kind: 'heroPower' })" :aria-label="`${details.power.name}, стоимость ${details.cost}`" @click.left.stop="input({ kind: 'heroPower' })">
        <CardArt :card-id="details.power.id" :symbol="'✦'" />
        <strong class="power-cost">{{ details.cost }}</strong>
      </button>
    </Slot>
  </div>
</template>

<style src="../styles/hero.css" />
<style src="../styles/weapon.css" />
