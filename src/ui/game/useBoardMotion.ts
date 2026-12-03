import { nextTick, onBeforeUnmount, watch, type Ref } from 'vue';
import { ANIMATION_MS, motionFactor } from './animationQueue';
import { groupSpeed } from './animationSpeed';
import { animationBusy, animationSpeeds, reducedMotion, retainBoardMotion } from './store';

export function useBoardMotion(row: Ref<HTMLElement | undefined>, ids: () => string) {
  const animations = new Map<Animation, () => void>();
  let generation = 0;
  function cancel() { generation++; animations.forEach((release, a) => { a.cancel(); release(); }); animations.clear(); }
  watch(animationBusy, busy => { if (!busy) cancel(); }, { flush: 'sync' });
  watch(ids, async () => {
    if (!animationBusy.value) { cancel(); return; }
    const version = ++generation, release = retainBoardMotion();
    const duration = ANIMATION_MS.move * motionFactor(reducedMotion(), groupSpeed(animationSpeeds.value, 'service'));
    const before = new Map(Array.from(row.value?.querySelectorAll<HTMLElement>('[data-token]') ?? [])
      .map(element => [element.dataset.token, element.getBoundingClientRect().left]));
    await nextTick();
    if (version !== generation || !row.value) { release(); return; }
    const scale = row.value.closest<HTMLElement>('.battle-scene')!;
    const ratio = scale.getBoundingClientRect().width / scale.clientWidth;
    const pending: Animation[] = [];
    for (const element of Array.from(row.value.querySelectorAll<HTMLElement>('[data-token]'))) {
      const left = before.get(element.dataset.token);
      if (left === undefined) continue;
      const dx = (left - element.getBoundingClientRect().left) / ratio;
      if (!dx) continue;
      const animation = element.animate([{ transform: `translateX(${dx}px)` }, { transform: 'translateX(0)' }],
        { duration, easing: 'ease-out' });
      pending.push(animation);
    }
    if (!pending.length) { release(); return; }
    release(duration);
    let remaining = pending.length;
    for (const animation of pending) {
      const done = () => {
        if (!animations.delete(animation)) return;
        if (!--remaining) release();
      };
      animations.set(animation, done);
      animation.onfinish = done; animation.oncancel = done;
    }
  });
  onBeforeUnmount(cancel);
}
