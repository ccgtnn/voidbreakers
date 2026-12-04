import { computed, watch } from 'vue';
import { actions, animationBusy, presentChoice, inputBusy, match, viewer, shownViewer, mode } from './store';
import { hasPresentedChoice } from './presentation';
import { choiceScene } from './structureSteps';
import type { MatchState } from '../../engine/index';

type Choice = MatchState['pendingChoices'][number];
/** Visibility may precede the human mulligan turn; answering always requires the first token. */
export function useChoicePresentation(handoff: () => boolean) {
  watch([match, animationBusy, handoff], () => {
    if (!handoff() && !animationBusy.value) presentChoice();
  }, { immediate: true, flush: 'post' });
  const scene = computed(() => {
    const first = match.value.pendingChoices[0];
    const token = mode.value === 'bot'
      ? match.value.pendingChoices.find(c => c.player === viewer.value && c.kind === 'mulligan') ?? first : first;
    if (!token || token.player !== viewer.value || handoff()
      || mode.value === 'hot-seat' && viewer.value !== shownViewer.value) return;
    const data = choiceScene(match.value, viewer.value);
    return data ? { ...data, token } : undefined;
  });
  const isCurrent = (token: Choice | undefined) => token !== undefined && token === match.value.pendingChoices[0];
  const interactive = computed(() => !handoff() && !inputBusy.value && isCurrent(scene.value?.token) && hasPresentedChoice());
  const chooseAction = (index: number, token = scene.value?.token) => isCurrent(token) && hasPresentedChoice()
    ? actions.value.find(a => a.type === 'choose' && a.index === index) : undefined;
  return { scene, interactive, chooseAction, isCurrent };
}
