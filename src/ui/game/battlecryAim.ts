import type { EntityRef } from '../../effects/index';
import { characterKey } from './animationQueue';

/** Read the presented characters, including identities no longer present in after. */
export function battlecryEndpoints(scene: HTMLElement, source: EntityRef, target: EntityRef) {
  const rect = scene.getBoundingClientRect(), scale = rect.width / scene.clientWidth;
  if (!scale) return;
  const point = (ref: EntityRef) => {
    const element = scene.querySelector<HTMLElement>(`[data-character="${characterKey(ref)}"]`);
    if (!element) return;
    const box = element.getBoundingClientRect();
    return { x: (box.left + box.width / 2 - rect.left) / scale,
      y: (box.top + box.height / 2 - rect.top) / scale };
  };
  const origin = point(source), end = point(target);
  if (origin && end) return { origin, end };
}
