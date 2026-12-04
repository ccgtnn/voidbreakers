import { wavePhases } from './wavePhases';
import { botRevealFrames, botRevealPhases, botRevealPosition } from './botCardReveal';
import { ANIMATION_MS, characterKey, motionFactor, type AnimationStep } from './animationQueue';
import { shown, shownViewer } from './store';

/** Geometry adapter for card reveals, hand landings and the separate armor impact. */
export function animateCast(scene: HTMLElement, step: AnimationStep, reduced: boolean, animations: Animation[] = []) {
  const styles = getComputedStyle(scene), rect = scene.getBoundingClientRect();
  const scale = rect.width / scene.clientWidth;
  const number = (name: string) => parseFloat(styles.getPropertyValue(name));
  const find = (selector: string) => scene.querySelector<HTMLElement>(selector);
  const box = (element: HTMLElement) => {
    const r = element.getBoundingClientRect();
    return { x: (r.left + r.width / 2 - rect.left) / scale, y: (r.top + r.height / 2 - rect.top) / scale,
      width: r.width / scale, height: r.height / scale };
  };
  const place = (element: HTMLElement, x: number, y: number, width: number, height: number) => {
    Object.assign(element.style, { left: `${x - width / 2}px`, top: `${y - height / 2}px`, width: `${width}px`, height: `${height}px` });
  };
  const play = (element: HTMLElement, frames: Keyframe[], duration: number, easing = 'ease-in-out', delay = 0) => {
    animations.push(element.animate(frames, { duration, delay, fill: 'both', easing }));
  };
  for (const [index, item] of step.items.entries()) {
    const effect = find(`[data-cast="${index}"]`);
    if (!effect) continue;
    if (item.kind === 'castShow') {
      const width = number('--card-width-logical'), height = number('--card-height-logical');
      if (item.botReveal) {
        const portrait = find(`[data-character="hero-${item.event.player}-"]`);
        if (!portrait) continue;
        const size = number('--cast-bot-scale'), shift = reduced ? 0 : number('--cast-bot-shift');
        const position = botRevealPosition(box(portrait), {
          sceneWidth: scene.clientWidth, sceneHeight: scene.clientHeight, width, height, scale: size,
          gap: number('--cast-bot-gap'), offsetX: number('--cast-bot-offset-x'), offsetY: number('--cast-bot-offset-y'),
          margin: number('--cast-bot-margin'), shift,
        });
        place(effect, position.x, position.y, width, height);
        const phases = botRevealPhases(reduced, step.speed);
        play(effect, botRevealFrames(phases, size, shift), phases.duration, 'linear');
        continue;
      }
      place(effect, scene.clientWidth / 2, scene.clientHeight / 2, width, height);
      const size = number(item.large ? '--cast-enemy-scale' : '--cast-own-scale');
      play(effect, [{ transform: `translateY(${reduced ? 0 : number('--cast-reveal-shift')}px) scale(${size * .9})`, opacity: 0 },
        { transform: `translateY(0) scale(${size})`, opacity: 1, offset: .2 },
        { transform: `translateY(0) scale(${size})`, opacity: 1, offset: .65 },
        { transform: `translateY(0) scale(${size * 1.1})`, opacity: 0 }], ANIMATION_MS.castShow * motionFactor(reduced, step.speed));
    }
    if (item.kind === 'armorHit') {
      const armor = find(`[data-character="hero-${item.event.player}-"] .hero-armor`);
      const anchor = armor ?? find(`[data-character="hero-${item.event.player}-"]`);
      if (!anchor) continue;
      const target = box(anchor), duration = ANIMATION_MS.armorHit * motionFactor(reduced, step.speed);
      place(effect, target.x, target.y, target.width, target.height);
      if (step.kind === 'wave') {
        // Cache the old badge position: full absorption removes that badge at contact.
        const { contact, aftermath } = wavePhases(step.duration);
        play(effect, [{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 0 }], aftermath, 'ease-in-out', contact);
        continue;
      }
      const shift = reduced ? 0 : number('--armor-hit-shift');
      if (armor) play(armor, [{ transform: 'translateX(0)', opacity: 1 }, { transform: `translateX(${-shift}px)`, offset: .25 },
        { transform: `translateX(${shift}px)`, offset: .55 }, { transform: 'translateX(0)', opacity: 1 }], duration);
      play(effect, [{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 0 }], duration);
      effect.querySelectorAll<HTMLElement>('.armor-shard').forEach((shard, i) => {
        const drift = item.shattered && !reduced ? number('--armor-shard-travel') : 0;
        play(shard, [{ transform: 'translate(0,0)', opacity: 0 }, { opacity: 1, offset: .3 },
          { transform: `translate(${(i - 2.5) * drift / 3}px,${drift}px) rotate(${i * 25}deg)`, opacity: 0 }], duration);
      });
    }
    if (item.kind === 'summon' && item.played) {
      const target = find(`[data-character="${characterKey(item.event.target)}"]`);
      if (!target) continue;
      const to = box(target), player = item.event.player, own = player === shownViewer.value;
      const hand = shown.value.players[player].hand, cardIndex = hand.findIndex(c => c.instanceId === item.event.target.instanceId);
      const width = number('--card-width-logical'), height = number('--card-height-logical');
      const probe = document.createElement('div');
      Object.assign(probe.style, { position: 'absolute', visibility: 'hidden', width: 'var(--player-card-width)', height: 'var(--player-card-height)' });
      scene.append(probe);
      const handWidth = own ? parseFloat(getComputedStyle(probe).width) : number('--enemy-card-width');
      const handHeight = own ? parseFloat(getComputedStyle(probe).height) : number('--enemy-card-height');
      probe.remove();
      const from = item.origin ?? { x: number('--hand-x') + (Math.max(0, cardIndex) - (hand.length - 1) / 2) * (handWidth + number(own ? '--player-hand-gap' : '--enemy-hand-gap')),
        y: number(own ? '--player-hand-y' : '--enemy-hand-y') + handHeight / 2 };
      place(effect, from.x, from.y, width, height);
      const dx = to.x - from.x, dy = to.y - from.y;
      const duration = ANIMATION_MS[item.entrance === 'legendary' ? 'legendaryLanding' : 'landing'] * motionFactor(reduced, step.speed);
      const sx = to.width / width, sy = to.height / height;
      play(effect, reduced ? [{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }]
        : [{ transform: `translate(0,0) scale(${handWidth / width},${handHeight / height})`, opacity: 1 },
          { transform: `translate(${dx}px,${dy - number('--summon-lift')}px) scale(${sx},${sy})`, opacity: 1, offset: .55 },
          { transform: `translate(${dx}px,${dy}px) scale(${sx},${sy})`, opacity: 1, offset: .75 },
          { transform: `translate(${dx}px,${dy}px) scale(${sx},${sy})`, opacity: 0 }], duration);
      const retained = find(`[data-historical-key="${characterKey(item.event.target)}"]`);
      if (retained) play(retained, [{ transform: 'translateY(0) scale(.9)', opacity: 0 }, { opacity: 0, offset: .7 },
        { transform: `translateY(${reduced ? 0 : number('--summon-bounce')}px) scale(${item.entrance === 'legendary' ? 1.12 : 1.05})`, opacity: 1, offset: .85 },
        { transform: 'translateY(0) scale(1)', opacity: 1 }], duration);
      const burst = find(`[data-landing="${index}"]`);
      if (burst) {
        place(burst, to.x, to.y, to.width, to.height);
        burst.querySelectorAll<HTMLElement>('i').forEach((particle, i) => {
          const centered = particle.classList.contains('landing-dust') || particle.classList.contains('landing-flash');
          const angle = i * Math.PI / 4, distance = reduced || centered ? 0 : number('--landing-particle-travel') * (item.entrance === 'legendary' ? 1.5 : 1);
          play(particle, [{ transform: 'scale(.2)', opacity: 0 }, { opacity: 0, offset: .65 },
            { transform: `translate(${Math.cos(angle) * distance}px,${Math.sin(angle) * distance}px) scale(1.5)`, opacity: 1, offset: .8 },
            { transform: `translate(${Math.cos(angle) * distance * 1.3}px,${Math.sin(angle) * distance * 1.3}px) scale(2)`, opacity: 0 }], duration);
        });
      }
      const table = find('.battle-table');
      if (table && !reduced) {
        const shift = number('--landing-table-shake');
        play(table, [{ transform: 'translate(0,0)' }, { transform: 'translate(0,0)', offset: .7 },
          { transform: `translate(${shift}px,${shift}px)`, offset: .8 }, { transform: `translate(${-shift}px,0)`, offset: .9 }, { transform: 'translate(0,0)' }], duration);
      }
    }
  }
  return () => animations.forEach(a => a.cancel());
}
