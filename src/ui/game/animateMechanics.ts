import { ANIMATION_MS, animationTarget, characterKey, motionFactor, type AnimationStep } from './animationQueue';
import { animateWave } from './animateWave';
import { wavePhases } from './wavePhases';
import { animateProjectile } from './animateProjectile';
import { animationAfter, shownViewer, arriveAnimationItem } from './store';

/** Geometry is read once per step; WAAPI animates only transform/opacity. */
export function animateMechanics(scene: HTMLElement, step: AnimationStep, reduced: boolean, animations: Animation[] = []) {
  const styles = getComputedStyle(scene);
  const number = (name: string) => parseFloat(styles.getPropertyValue(name));
  const rect = scene.getBoundingClientRect(), scale = rect.width / scene.clientWidth;
  const point = (element: Element) => {
    const r = element.getBoundingClientRect();
    return { x: (r.left + r.width / 2 - rect.left) / scale, y: (r.top + r.height / 2 - rect.top) / scale,
      width: r.width / scale, height: r.height / scale };
  };
  const find = (selector: string) => scene.querySelector<HTMLElement>(selector);
  const place = (element: HTMLElement, x: number, y: number, width?: number, height?: number) => {
    element.style.left = `${x}px`; element.style.top = `${y}px`;
    if (width !== undefined) element.style.width = `${width}px`;
    if (height !== undefined) element.style.height = `${height}px`;
  };
  const play = (element: HTMLElement, frames: Keyframe[], duration: number, delay = 0) => {
    animations.push(element.animate(frames, { duration, delay, fill: 'both', easing: 'ease-in-out' }));
  };
  const probe = document.createElement('div');
  probe.style.position = 'absolute'; probe.style.visibility = 'hidden';
  scene.append(probe);
  const length = (name: string) => { probe.style.width = `var(${name})`; return parseFloat(getComputedStyle(probe).width); };
  const wave = step.kind === 'wave' ? wavePhases(step.duration) : undefined;
  for (const [index, item] of step.items.entries()) {
    const duration = wave && item.kind !== 'wave' ? wave.aftermath : ANIMATION_MS[item.kind] * motionFactor(reduced, step.speed);
    if (item.kind === 'power') {
      const power = find(`[data-power="${item.event.player}"]`);
      const base = power ? getComputedStyle(power).transform : 'none';
      const transform = base === 'none' ? '' : base;
      if (power) play(power, reduced ? [{ opacity: 1 }, { opacity: .4 }, { opacity: 1 }]
        : [{ transform: `${transform} rotateY(0deg)` }, { transform: `${transform} rotateY(180deg)` }, { transform: `${transform} rotateY(360deg)` }], duration);
      continue;
    }
    const effect = find(`[data-mechanic="${index}"]`);
    if (!effect) continue;
    if (item.kind === 'wave') {
      animations.push(...animateWave(effect, step.duration, reduced, shownViewer.value, styles));
      continue;
    }
    const ref = animationTarget(item);
    let anchor = find(`[data-character="${characterKey(ref)}"]`);
    if (item.kind === 'draw' || item.kind === 'burn' || item.kind === 'fatigue') anchor = find(`[data-deck="${item.event.player}"]`);
    if (item.kind === 'weaponBreak') anchor = find(`[data-weapon="${item.event.player}"]`);
    if (item.kind === 'armor') anchor = anchor?.querySelector<HTMLElement>('.hero-health') ?? anchor;
    if (!anchor) continue;
    const target = point(anchor);
    place(effect, target.x - target.width / 2, target.y - target.height / 2, target.width, target.height);
    let frames: Keyframe[] = [{ opacity: 0 }, { opacity: .9 }, { opacity: 0 }];
    let delay = wave?.contact ?? 0;
    if (item.kind === 'draw' || item.kind === 'burn') {
      const player = item.event.player, own = player === shownViewer.value;
      const hand = animationAfter.value.players[player].hand;
      const cardIndex = hand.findIndex(c => c.instanceId === item.event.card.instanceId);
      const width = length('--player-card-width'), height = length('--player-card-height');
      const gap = number(own ? '--player-hand-gap' : '--enemy-hand-gap');
      const targetWidth = own ? width : number('--enemy-card-width');
      const x = number('--hand-x') + ((cardIndex < 0 ? hand.length : cardIndex) - (hand.length - 1) / 2) * (targetWidth + gap);
      const targetHeight = own ? height : number('--enemy-card-height');
      const y = number(own ? '--player-hand-y' : '--enemy-hand-y') + targetHeight / 2;
      place(effect, target.x - width / 2, target.y - height / 2, width, height);
      const dx = item.kind === 'burn' ? -number('--mechanic-burn-drift') : x - target.x;
      const dy = item.kind === 'burn' ? -number('--mechanic-burn-lift') : y - target.y;
      delay = item.delay;
      frames = reduced ? [{ opacity: 0 }, { opacity: 1 }, { opacity: item.kind === 'burn' ? 0 : 1 }]
        : [{ transform: 'translate(0,0) scale(.5)', opacity: 0 },
          { transform: `translate(${dx * .5}px,${dy * .5 - number('--mechanic-arc')}px) scale(1)`, opacity: 1, offset: .5 },
          { transform: `translate(${dx}px,${dy}px) scale(${item.kind === 'burn' ? '1.3' : `${targetWidth / width},${targetHeight / height}`})`, opacity: item.kind === 'burn' ? 0 : 1 }];
    } else if (item.kind === 'projectile') {
      const origin = find(`[data-character="hero-${item.event.player}-"]`);
      if (!origin) continue;
      animations.push(...animateProjectile(effect, point(origin), target, step.duration, reduced, item.element));
      continue;
    } else if (item.kind === 'transform') {
      frames = [{ transform: `scale(${reduced ? 1 : number('--transform-flash-start')})`, opacity: 0 },
        { transform: 'scale(1)', opacity: number('--transform-flash-opacity'), offset: .4 },
        { transform: `scale(${reduced ? 1 : number('--transform-flash-scale')})`, opacity: 0 }];
    } else if (item.kind === 'armor') {
      frames = [{ transform: `translateX(${-number('--mechanic-armor-travel')}px) scale(1.4)`, opacity: 0 },
        { transform: 'translate(0,0) scale(1)', opacity: 1, offset: .6 }, { transform: 'scale(.5)', opacity: 0 }];
    } else if (['freeze', 'shieldGain', 'taunt'].includes(item.kind)) {
      frames = [{ transform: reduced ? 'scale(1)' : 'scale(.4)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }];
    } else if (['thaw', 'shieldPop', 'smoke', 'weaponBreak'].includes(item.kind)) {
      frames = [{ transform: 'scale(1)', opacity: 1 }, { transform: `scale(${reduced ? 1 : number('--mechanic-pop-scale')})`, opacity: 0 }];
    }
    if (wave) {
      // Backwards fill must hide even status-loss overlays until the common contact.
      if (frames[0]?.opacity !== 0) frames = [{ opacity: 0, offset: 0 }, { ...frames[0], offset: .01 }, ...frames.slice(1)];
      if (reduced) frames = frames.map(({ transform: _transform, ...frame }) => frame);
    }
    play(effect, frames, duration, delay);
    if (item.kind === 'draw') animations.at(-1)!.onfinish = () => arriveAnimationItem(step, item);
    if (item.kind === 'burn') {
      const flash = effect.querySelector<HTMLElement>('.mechanic-burn-flash');
      if (flash) play(flash, [{ opacity: 0 }, { opacity: 0, offset: .35 }, { opacity: 1, offset: .65 }, { opacity: 0 }], duration, delay);
    }
    if (!wave && ['thaw', 'shieldPop', 'weaponBreak', 'burn', 'smoke'].includes(item.kind)) {
      const shards = effect.querySelectorAll<HTMLElement>('.mechanic-shard');
      shards.forEach((shard, shardIndex) => {
        const angle = shardIndex / shards.length * Math.PI * 2;
        const distance = reduced ? 0 : number('--mechanic-shard-travel');
        play(shard, [{ transform: 'translate(0,0) rotate(0deg)', opacity: 0 },
          { transform: `translate(${Math.cos(angle) * distance * .5}px,${Math.sin(angle) * distance * .5}px) rotate(30deg)`, opacity: 1, offset: .35 },
          { transform: `translate(${Math.cos(angle) * distance}px,${Math.sin(angle) * distance + distance}px) rotate(70deg)`, opacity: 0 }], duration, delay);
      });
    }
  }
  probe.remove();
  return () => animations.forEach(animation => animation.cancel());
}
