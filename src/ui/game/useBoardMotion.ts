import { nextTick, onBeforeUnmount, watch, type Ref } from 'vue';
import { ANIMATION_MS, motionFactor } from './animationQueue';
import { animationBusy, animationStep, reducedMotion } from './store';

export function useBoardMotion(row: Ref<HTMLElement | undefined>, ids: () => string) {
  const animations = new Set<Animation>();
  let generation = 0;
  function cancel() { generation++; animations.forEach(a => a.cancel()); animations.clear(); }
  watch(animationBusy, busy => { if (!busy) cancel(); }, { flush: 'sync' });
  watch(ids, async () => {
    if (!animationBusy.value) { cancel(); return; }
    const version = ++generation;
    const before = new Map(Array.from(row.value?.querySelectorAll<HTMLElement>('[data-token]') ?? [])
      .map(element => [element.dataset.token, element.getBoundingClientRect().left]));
    await nextTick();
    if (version !== generation || !row.value) return;
    const scale = row.value.closest<HTMLElement>('.battle-scene')!;
    const ratio = scale.getBoundingClientRect().width / scale.clientWidth;
    for (const element of Array.from(row.value.querySelectorAll<HTMLElement>('[data-token]'))) {
      const left = before.get(element.dataset.token);
      if (left === undefined) continue;
      const dx = (left - element.getBoundingClientRect().left) / ratio;
      if (!dx) continue;
      const animation = element.animate([{ transform: `translateX(${dx}px)` }, { transform: 'translateX(0)' }],
        { duration: ANIMATION_MS.move * motionFactor(reducedMotion(), animationStep.value?.speed), easing: 'ease-out' });
      animations.add(animation);
      animation.onfinish = () => animations.delete(animation);
    }
  });
  onBeforeUnmount(cancel);
}
