import { WAVE_PHASES } from './wavePhases';

/** Fixed scenery only; target transforms and the queue remain owned by their adapters. */
export function animateWave(effect: HTMLElement, duration: number, reduced: boolean,
  viewer: number, styles: CSSStyleDeclaration): Animation[] {
  const animations: Animation[] = [];
  const number = (name: string) => parseFloat(styles.getPropertyValue(name));
  const { prepared, contact } = WAVE_PHASES;
  const play = (node: HTMLElement, frames: Keyframe[]) => {
    animations.push(node.animate(frames, { duration, fill: 'both', easing: 'linear' }));
  };
  for (const half of Array.from(effect.querySelectorAll<HTMLElement>('[data-wave-player]'))) {
    const friendly = Number(half.dataset.wavePlayer) === viewer;
    const height = number('--table-height') / 2;
    half.style.left = `${number('--table-x')}px`;
    half.style.top = `${number('--table-y') + (friendly ? height : 0)}px`;
    half.style.width = `${number('--table-width')}px`; half.style.height = `${height}px`;
    half.style.setProperty('--wave-origin', friendly ? 'center top' : 'center bottom');
    const direction = friendly ? 1 : -1;
    const boundary = half.querySelector<HTMLElement>('.wave-boundary');
    const front = half.querySelector<HTMLElement>('.wave-front');
    const flash = half.querySelector<HTMLElement>('.wave-flash');
    if (boundary) play(boundary, [{ opacity: 0 }, { opacity: .35, offset: prepared },
      { opacity: .35, offset: contact }, { opacity: .65, offset: contact + .04 }, { opacity: 0 }]);
    if (front) play(front, reduced ? [{ opacity: 0 }, { opacity: 0 }] : [
      { transform: 'scaleY(.02)', opacity: 0 }, { transform: 'scaleY(.02)', opacity: .8, offset: prepared },
      { transform: 'scaleY(1)', opacity: .8, offset: contact }, { transform: 'scaleY(1)', opacity: 0 },
    ]);
    if (flash) play(flash, [{ opacity: 0 }, { opacity: 0, offset: contact },
      { opacity: .16, offset: contact + .04 }, { opacity: 0 }]);
    half.querySelectorAll<HTMLElement>('.wave-particle').forEach((particle, index) => {
      particle.style.left = `${(index + 1) * 100 / 7}%`;
      particle.style.top = friendly ? '0%' : '100%';
      play(particle, reduced ? [{ opacity: 0 }, { opacity: 0 }] : [
        { transform: 'translateY(0px) scale(.4)', opacity: 0 },
        { transform: 'translateY(0px) scale(.4)', opacity: 0, offset: prepared },
        { transform: `translateY(${height * direction}px) scale(1)`, opacity: .65, offset: contact },
        { transform: `translateY(${height * direction}px) scale(.5)`, opacity: 0 },
      ]);
    });
  }
  return animations;
}
