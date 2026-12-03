import type { AnimationStep } from './animationQueue';
import type { StructureGeometry } from './structureGeometry';

/** Cracks precede portrait fragments, then the result and finally its controls. */
export function animateMatchEnd(g: StructureGeometry, step: AnimationStep, reduced: boolean) {
  const { find, box, place, play, number } = g, data = step.structure;
  if (!data?.losers) return;
  for (const player of data.losers) {
    const hero = find(`[data-character="hero-${player}-"]`);
    const effect = find(`[data-hero-fracture="${player}"]`);
    if (!hero) continue;
    const portrait = hero.querySelector<HTMLElement>('.hero-portrait');
    if (portrait && step.kind !== 'heroCrack') play(portrait, [{ opacity: 0 }, { opacity: 0 }], step.duration);
    if (!effect) continue;
    const target = box(hero);
    place(effect, target.x, target.y, target.width, target.height);
    if (step.kind === 'heroCrack') {
      effect.querySelectorAll<HTMLElement>('.hero-crack-ray').forEach((ray, i) => {
        const rotation = i * number('--structure-ray-angle');
        play(ray, [{ transform: `rotate(${rotation}deg) scaleY(.1)`, opacity: 0 },
          { transform: `rotate(${rotation}deg) scaleY(1)`, opacity: 1 }], step.duration);
      });
    } else if (step.kind === 'heroShatter') {
      effect.querySelectorAll<HTMLElement>('.hero-fragment').forEach((fragment, i, shards) => {
        const angle = i / shards.length * Math.PI * 2;
        const distance = reduced ? 0 : number('--structure-shard-travel');
        play(fragment, [{ transform: 'translate(0,0) rotate(0deg)', opacity: 1 },
          { transform: `translate(${Math.cos(angle) * distance}px,${Math.sin(angle) * distance + distance}px) rotate(${(i - 3) * number('--structure-shard-rotation')}deg)`, opacity: 0 }], step.duration);
      });
    }
  }
  const overlay = find('.match-result');
  if (!overlay) return;
  if (step.kind === 'resultBanner') {
    play(overlay, [{ opacity: 0 }, { opacity: 1, offset: .4 }, { opacity: 1 }], step.duration);
    const title = find('.result-title'), emblem = find('.result-emblem');
    for (const element of [title, emblem]) if (element) {
      play(element, [{ opacity: 0, transform: `translateY(${reduced ? 0 : number('--structure-enter-shift')}px) scale(.9)` },
        { opacity: 1, transform: 'translateY(0) scale(1)' }], step.duration);
    }
    overlay.querySelectorAll<HTMLElement>('.result-spark').forEach((spark, i) => {
      const angle = i * Math.PI / 4, distance = reduced ? 0 : number('--structure-spark-travel');
      play(spark, [{ opacity: 0, transform: 'translate(0,0) scale(.2)' },
        { opacity: 1, offset: .5 }, { opacity: 0, transform: `translate(${Math.cos(angle) * distance}px,${Math.sin(angle) * distance}px) scale(.5)` }], step.duration);
    });
  }
  if (step.kind === 'resultButtons') {
    const buttons = find('.result-buttons');
    if (buttons) play(buttons, [{ opacity: 0 }, { opacity: 1 }], step.duration);
  }
}
