<script setup lang="ts">
import { animationCompleted, animationItems, animationStep, animationAfter } from '../game/store';
import { heroPresentation, statusPresentation } from '../game/mechanicView';
import { hasProperty } from '../../engine/index';
import { impactDisplay, impactClasses } from '../game/animationView';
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
const props = defineProps<{ side: 'enemy' | 'player'; player: PlayerState; playerId: PlayerId; hero: HeroDef }>();
const details = computed(() => heroPresentation(props.player, props.playerId, animationAfter.value.players[props.playerId],
  animationCompleted.value, animationItems.value));
const character = computed(() => ({ kind: 'hero' as const, player: props.playerId }));
const statuses = computed(() => statusPresentation({
  frozen: hasProperty(props.player.hero, 'frozen'), divineShield: hasProperty(props.player.hero, 'divineShield'),
  stealth: hasProperty(props.player.hero, 'stealth'),
}, character.value, animationCompleted.value, animationItems.value));
const weaponBreaking = computed(() => animationStep.value?.items.some(i => i.kind === 'weaponBreak' && i.event.player === props.playerId));
const { available, selection, input, characterClasses } = useControls();
const powerAvailable = computed(() => props.side === 'player' && available.value.heroPower);
</script>

<template>
  <div @dragstart.prevent class="hero-group" :class="`side-${side}`">
    <Slot kind="weapon" :data-weapon="playerId">
      <template v-if="details.weapon && !weaponBreaking">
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
      <strong class="hero-health" :aria-label="`Здоровье: ${impactDisplay(character)?.health ?? details.health}`"><span :class="{ 'health-hidden': impactDisplay(character) !== undefined }">{{ details.health }}</span>
        <span v-if="impactDisplay(character) !== undefined" class="hero-health-overlay">{{ impactDisplay(character)?.health }}</span></strong>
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
