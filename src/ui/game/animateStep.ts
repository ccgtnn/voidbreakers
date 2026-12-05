import { animatePriestCanvas } from './animatePriestCanvas';
import { animateStructure } from './animateStructure';
import { animateCast } from './animateCast';
import { animateMechanics } from './animateMechanics';
import { arriveAnimationItem } from './store';
import type { EntityRef } from '../../effects/index';
import { animationTarget, characterKey, type AnimationStep } from './animationQueue';

/** Visual adapters share phase clocks, pause and disposal; gameplay remains in playback. */
export function animateStep(scene: HTMLElement, step: AnimationStep, reduced: boolean, animations: Animation[] = []) {
  const stopCanvas = animatePriestCanvas(scene, step, reduced, animations);
  animateStructure(scene, step, reduced, animations);
  animateCast(scene, step, reduced, animations);
  animateMechanics(scene, step, reduced, animations);
  const styles = getComputedStyle(scene);
  const number = (name: string) => parseFloat(styles.getPropertyValue(name));
  const windup = number('--attack-windup-distance');
  const character = (ref: EntityRef) => scene.querySelector<HTMLElement>(`[data-character="${characterKey(ref)}"]`);
  const scale = scene.getBoundingClientRect().width / scene.clientWidth;
  for (const item of step.items) {
    const element = character(animationTarget(item));
    if (!element) continue;
    const transform = getComputedStyle(element).transform;
    const base = transform === 'none' ? '' : transform;
    let frames: Keyframe[] = [];
    switch (item.kind) {
      case 'attack': {
        const defender = character(item.event.defender);
        if (!defender) continue;
        const from = element.getBoundingClientRect(), to = defender.getBoundingClientRect();
        const dx = (to.left + to.width / 2 - from.left - from.width / 2) / scale;
        const dy = (to.top + to.height / 2 - from.top - from.height / 2) / scale;
        frames = reduced ? [{ opacity: 1 }, { opacity: .6 }, { opacity: 1 }]
          : [{ transform: `${base} translate(0,0) scale(1)` },
            { transform: `${base} translate(${-dx * windup}px,${-dy * windup}px) scale(${number('--attack-windup-scale')})`, offset: .25 },
            { transform: `${base} translate(${dx}px,${dy}px) scale(1)`, offset: .65 },
            { transform: `${base} translate(0,0) scale(1)` }];
        break;
      }
      case 'death': frames = [{ transform: `${base} scale(1) rotate(0deg)`, opacity: 1 },
        { transform: `${base} scale(${number('--death-scale')}) rotate(${reduced ? 0 : number('--death-tilt')}deg)`, opacity: 0 }]; break;
      case 'summon':
        if (item.played) continue;
        frames = reduced ? [{ opacity: 0 }, { opacity: 1 }]
        : [{ transform: `${base} translateY(${-number('--summon-lift')}px) scale(${number('--summon-start-scale')})`, opacity: 0 },
          { transform: `${base} translateY(${number('--summon-bounce')}px) scale(${number('--summon-impact-scale')})`, opacity: 1, offset: .75 },
          { transform: `${base} translateY(0) scale(1)`, opacity: 1 }]; break;
      default: continue;
      case 'impact': continue; // Splats and health pulses are scoped to the same step in CSS.
    }
    const options = { duration: step.duration, easing: 'ease-in-out', fill: 'forwards' as const };
    animations.push(element.animate(frames, options));
    if (item.kind === 'summon') animations.at(-1)!.onfinish = () => arriveAnimationItem(step, item);

  }
  return () => { stopCanvas?.(); animations.forEach(animation => animation.cancel()); };
}
