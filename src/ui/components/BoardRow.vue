<script setup lang="ts">
import { presentationPosition } from '../game/presentation';
import { match } from '../game/store';
import { isSummoningSick } from '../game/mechanicView';
import { ref } from 'vue';
import { useBoardMotion } from '../game/useBoardMotion';
import { characterKey } from '../game/animationQueue';
import { impactClasses } from '../game/animationView';
import type { PlayerId } from '../../engine/index';
import type { boardMinion } from '../game/selectors';
import { useControls } from '../game/controls';
import MinionToken from './MinionToken.vue';
import CharacterNumbers from './CharacterNumbers.vue';
const props = defineProps<{ side: 'enemy' | 'player'; player: PlayerId; minions: (ReturnType<typeof boardMinion> & { arriving?: boolean; inFlight?: boolean; interactive?: boolean })[] }>();
const row = ref<HTMLElement>();
useBoardMotion(row, () => props.minions.map(r => r.instanceId).join(','));
const { available, input, characterClasses, dropPosition } = useControls();
function positionAt(index: number) {
  return presentationPosition(props.player, props.minions.map(m => m.instanceId), index);
}
function sleeping(instanceId: number) {
  const minion = match.value.players[props.player].board.find(m => m.instanceId === instanceId);
  return minion ? isSummoningSick(minion, match.value.turn) : false;
}
</script>

<template>
  <section ref="row" @dragstart.prevent class="board-row" :class="[`board-${side}`, { empty: !minions.length }]" @click.self="input({ kind: 'cancel' })"
    :aria-label="side === 'player' ? 'Ваши существа' : 'Существа соперника'">
      <div v-for="(entry, position) in minions" :key="entry.instanceId" class="board-character" :data-token="entry.instanceId" :class="{ 'drag-before': side === 'player' && dropPosition !== undefined && positionAt(position) < dropPosition,
          'drag-after': side === 'player' && dropPosition !== undefined && positionAt(position) >= dropPosition }">
        <button v-if="side === 'player' && available.positions.includes(positionAt(position))" class="position-gap"
          :data-input="JSON.stringify({ kind: 'position', position: positionAt(position) })" :data-position="positionAt(position)" :aria-label="`Позиция ${position + 1}`" @click.left.stop="input({ kind: 'position', position: positionAt(position) })" />
        <button class="character-button" :style="entry.inFlight ? { visibility: 'hidden' } : undefined" :inert="entry.arriving || entry.interactive === false" :class="[characterClasses({ kind: 'minion', player, instanceId: entry.instanceId }), impactClasses({ kind: 'minion', player, instanceId: entry.instanceId })]"
          :data-character="characterKey({ kind: 'minion', player, instanceId: entry.instanceId })"
          :data-preview-id="entry.card.id"
          :data-input="entry.arriving || entry.interactive === false ? undefined : JSON.stringify({ kind: 'character', ref: { kind: 'minion', player, instanceId: entry.instanceId } })"
          :aria-label="entry.card.name" @click.left.stop="input({ kind: 'character', ref: { kind: 'minion', player, instanceId: entry.instanceId } })">
          <MinionToken v-bind="entry" :sleeping="!entry.frozen && sleeping(entry.instanceId)" />
          <CharacterNumbers :character="{ kind: 'minion', player, instanceId: entry.instanceId }" />
        </button>
      </div>
    <button v-if="side === 'player' && available.positions.includes(positionAt(minions.length))" class="position-gap final-gap"
      :data-input="JSON.stringify({ kind: 'position', position: positionAt(minions.length) })" :data-position="positionAt(minions.length)" :aria-label="`Позиция ${minions.length + 1}`" @click.left.stop="input({ kind: 'position', position: positionAt(minions.length) })" />
  </section>
</template>

<style src="../styles/board-row.css" />
