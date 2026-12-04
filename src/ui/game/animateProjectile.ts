import type { SpellElement } from './vfx';

interface Point { x: number; y: number }
// All offsets belong to the existing projectile interval; no extra clock or target transform.
export const PROJECTILE_PHASES = { prepared: .18, contact: .84 } as const;
export function animateProjectile(effect: HTMLElement, from: Point, to: Point,
  duration: number, reduced: boolean, element: SpellElement): Animation[] {
  const animations: Animation[] = [];
  const styles = getComputedStyle(effect);
  const number = (name: string) => parseFloat(styles.getPropertyValue(name));
  const size = number('--projectile-size');
  const dx = to.x - from.x, dy = to.y - from.y;
  const angle = Math.atan2(dy, dx) * 180 / Math.PI;
  const { prepared, contact } = PROJECTILE_PHASES;
  effect.style.left = `${from.x - size / 2}px`; effect.style.top = `${from.y - size / 2}px`;
  effect.style.width = effect.style.height = `${size}px`;
  effect.style.setProperty('--projectile-angle', `${angle}deg`);
  const play = (selector: string, frames: Keyframe[]) => {
    effect.querySelectorAll<HTMLElement>(selector).forEach(node => {
      animations.push(node.animate(frames, { duration, fill: 'both', easing: 'linear' }));
    });
  };
  const charge = effect.querySelector<HTMLElement>('.projectile-charge');
  if (reduced) {
    // A stationary outline at the recipient, with no flight, recoil or particle movement.
    effect.style.left = `${to.x - size / 2}px`; effect.style.top = `${to.y - size / 2}px`;
    play('.projectile-charge, .projectile-flight, .projectile-contact', [{ opacity: 0 }, { opacity: 0 }]);
    if (charge) animations.push(charge.animate([{ opacity: 0 }, { opacity: .65 }, { opacity: 0 }],
      { duration, fill: 'both' }));
    return animations;
  }
  play('.projectile-charge', [
    { transform: 'scale(.35)', opacity: 0 }, { transform: 'scale(1.2)', opacity: .75, offset: prepared },
    { transform: 'scale(.7)', opacity: 0, offset: prepared + .08 }, { opacity: 0 },
  ]);
  play('.projectile-flight', [
    { transform: 'translate(0px,0px) scale(.5)', opacity: 0 },
    { transform: 'translate(0px,0px) scale(.8)', opacity: 1, offset: prepared },
    { transform: `translate(${dx}px,${dy}px) scale(1)`, opacity: 1, offset: contact },
    { transform: `translate(${dx}px,${dy}px) scale(.4)`, opacity: 0, offset: contact + .04 }, { opacity: 0 },
  ]);
  const mark = effect.querySelector<HTMLElement>('.projectile-contact');
  if (mark) { mark.style.left = `${dx}px`; mark.style.top = `${dy}px`; }
  play('.projectile-contact', [
    { transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(.4)', opacity: 0, offset: contact },
    { transform: `scale(${element === 'heal' ? 1 : 1.3})`, opacity: .7, offset: .92 },
    { transform: 'scale(1)', opacity: 0 },
  ]);
  effect.querySelectorAll<HTMLElement>('.projectile-particle').forEach((particle, index) => {
    const direction = index / 4 * Math.PI * 2;
    const distance = number('--projectile-particle-travel');
    const x = Math.cos(direction) * distance;
    const y = element === 'heal' || element === 'fire' ? -distance * (1 + index / 4) : Math.sin(direction) * distance;
    animations.push(particle.animate([
      { transform: 'translate(0px,0px) scale(.4)', opacity: 0 },
      { transform: 'translate(0px,0px) scale(.4)', opacity: 0, offset: contact },
      { opacity: .8, offset: .9 }, { transform: `translate(${x}px,${y}px) scale(.6)`, opacity: 0 },
    ], { duration, fill: 'both', easing: 'ease-out' }));
  });
  return animations;
}
