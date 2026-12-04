import { computed, watch } from 'vue';
import { actions, animationBusy, presentChoice, inputBusy, match, viewer, shownViewer, mode } from './store';
import { hasPresentedChoice } from './presentation';
import { choiceScene } from './structureSteps';
import type { MatchState } from '../../engine/index';

type Choice = MatchState['pendingChoices'][number];
/** Interactive choices are current; historical choice rows belong only to the effects layer. */
export function useChoicePresentation(handoff: () => boolean) {
  watch([match, animationBusy, handoff], () => {
    if (!handoff() && !animationBusy.value) presentChoice();
  }, { immediate: true, flush: 'post' });
  const scene = computed(() => {
    const token = match.value.pendingChoices[0];
    if (!token || token.player !== viewer.value || handoff()
      || mode.value === 'hot-seat' && viewer.value !== shownViewer.value) return;
    const data = choiceScene(match.value, viewer.value);
    return data ? { ...data, token } : undefined;
  });
  const interactive = computed(() => !handoff() && !inputBusy.value && !!scene.value && hasPresentedChoice());
  const isCurrent = (token: Choice | undefined) => token !== undefined && token === match.value.pendingChoices[0];
  const chooseAction = (index: number, token = scene.value?.token) => isCurrent(token) && hasPresentedChoice()
    ? actions.value.find(a => a.type === 'choose' && a.index === index) : undefined;
  return { scene, interactive, chooseAction, isCurrent };
}
