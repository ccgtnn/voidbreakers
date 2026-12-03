import { computed, watch } from 'vue';
import { actions, animationBusy, animationStep, presentChoice, inputBusy, shown, shownViewer } from './store';
import { choiceScene } from './structureSteps';

/** Privacy and queue completion gate the interactive row; no match state is changed here. */
export function useChoicePresentation(handoff: () => boolean) {
  watch([shown, animationBusy, handoff], () => {
    if (!handoff() && !animationBusy.value) presentChoice();
  }, { immediate: true, flush: 'post' });
  const scene = computed(() => {
    const animated = animationStep.value?.structure;
    if (animated?.choice) return animated;
    if (animationBusy.value) return;
    const pending = shown.value.pendingChoices[0];
    if (pending?.player !== shownViewer.value) return;
    return choiceScene(shown.value, shownViewer.value);
  });
  const interactive = computed(() => !handoff() && !inputBusy.value && scene.value?.player === shownViewer.value);
  const chooseAction = (index: number) => actions.value.find(a => a.type === 'choose' && a.index === index);
  return { scene, interactive, chooseAction };
}
