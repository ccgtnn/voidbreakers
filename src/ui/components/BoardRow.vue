<script setup lang="ts">
import { shown, animationAfter } from '../game/store';
import { isSummoningSick } from '../game/mechanicView';
import { ref } from 'vue';
import { useBoardMotion } from '../game/useBoardMotion';
import { characterKey } from '../game/animationQueue';
import { impactDisplay, impactClasses } from '../game/animationView';
import type { PlayerId } from '../../engine/index';
import type { boardMinion } from '../game/selectors';
import { useBoardTokens } from '../game/boardTokens';
import { useControls } from '../game/controls';
import MinionToken from './MinionToken.vue';
import CharacterNumbers from './CharacterNumbers.vue';
const props = defineProps<{ side: 'enemy' | 'player'; player: PlayerId; minions: ReturnType<typeof boardMinion>[] }>();
const row = ref<HTMLElement>();
const rows = useBoardTokens(() => props.minions, () => props.player);
useBoardMotion(row, () => rows.value.map(r => r.entry.instanceId).join(','));
const { available, input, characterClasses, dropPosition } = useControls();
function sleeping(instanceId: number) {
  const minion = shown.value.players[props.player].board.find(m => m.instanceId === instanceId)
    ?? animationAfter.value.players[props.player].board.find(m => m.instanceId === instanceId);
  return minion ? isSummoningSick(minion, shown.value.turn) : false;
}
</script>

<template>
  <section ref="row" @dragstart.prevent class="board-row" :class="[`board-${side}`, { empty: !minions.length }]" @click.self="input({ kind: 'cancel' })"
    :aria-label="side === 'player' ? 'Ваши существа' : 'Существа соперника'">
      <div v-for="{ entry, position, dying } in rows" :key="entry.instanceId" class="board-character" :data-token="entry.instanceId" :class="{ 'death-playing': dying, 'drag-before': side === 'player' && dropPosition !== undefined && position < dropPosition,
          'drag-after': side === 'player' && dropPosition !== undefined && position >= dropPosition }">
        <button v-if="!dying && side === 'player' && available.positions.includes(position)" class="position-gap"
          :data-input="JSON.stringify({ kind: 'position', position })" :data-position="position" :aria-label="`Позиция ${position + 1}`" @click.left.stop="input({ kind: 'position', position })" />
        <button class="character-button" :disabled="dying" :class="[characterClasses({ kind: 'minion', player, instanceId: entry.instanceId }), impactClasses({ kind: 'minion', player, instanceId: entry.instanceId })]"
          :data-character="characterKey({ kind: 'minion', player, instanceId: entry.instanceId })"
          :data-preview-id="entry.card.id"
          :data-input="JSON.stringify({ kind: 'character', ref: { kind: 'minion', player, instanceId: entry.instanceId } })"
          :aria-label="entry.card.name" @click.left.stop="input({ kind: 'character', ref: { kind: 'minion', player, instanceId: entry.instanceId } })">
          <MinionToken v-bind="entry" :sleeping="!dying && !entry.frozen && sleeping(entry.instanceId)"
            :overlay-health="impactDisplay({ kind: 'minion', player, instanceId: entry.instanceId })?.health"
            :damaged="impactDisplay({ kind: 'minion', player, instanceId: entry.instanceId })?.damaged ?? entry.damaged" />
          <span v-if="dying" class="death-shade" aria-hidden="true" />
          <CharacterNumbers :character="{ kind: 'minion', player, instanceId: entry.instanceId }" />
        </button>
      </div>
    <button v-if="side === 'player' && available.positions.includes(minions.length)" class="position-gap final-gap"
      :data-input="JSON.stringify({ kind: 'position', position: minions.length })" :data-position="minions.length" :aria-label="`Позиция ${minions.length + 1}`" @click.left.stop="input({ kind: 'position', position: minions.length })" />
  </section>
</template>

<style src="../styles/board-row.css" />
