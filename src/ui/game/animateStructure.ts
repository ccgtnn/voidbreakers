import type { PlayerId } from '../../engine/index';
import { ANIMATION_MS, motionFactor, type AnimationStep } from './animationQueue';
import { animationAfter, shownViewer } from './store';
import { structureGeometry } from './structureGeometry';
import { animateMatchEnd } from './animateMatchEnd';

/** Choice rows keep their geometry; flights are transforms relative to their resting row. */
export function animateStructure(scene: HTMLElement, step: AnimationStep, reduced: boolean, animations: Animation[] = []) {
  const data = step.structure;
  if (!data) return () => {};
  const g = structureGeometry(scene, animations), factor = motionFactor(reduced, step.speed);
  const { number, find, box, place, play } = g;
  const handTarget = (player: PlayerId, cardId: string, instanceId?: number) => {
    const own = player === shownViewer.value, hand = animationAfter.value.players[player].hand;
    const index = instanceId === undefined ? hand.map(c => c.cardId).lastIndexOf(cardId) : hand.findIndex(c => c.instanceId === instanceId);
    const width = own ? g.length('--player-card-width') : number('--enemy-card-width');
    const height = own ? g.length('--player-card-height') : number('--enemy-card-height');
    return { x: number('--hand-x') + (Math.max(0, index) - (hand.length - 1) / 2) * (width + number(own ? '--player-hand-gap' : '--enemy-hand-gap')),
      y: number(own ? '--player-hand-y' : '--enemy-hand-y') + height / 2, width, height };
  };
  const history = scene.querySelector<HTMLElement>('[data-historical-choice]');
  const row = Array.from(history?.querySelectorAll<HTMLElement>('[data-choice-card]') ?? []);
  row.forEach((card, index) => {
    const entry = data.cards[index];
    if ((!entry && !data.branches?.[index]) || !data.choice) return;
    const target = box(card), transform = getComputedStyle(card).transform;
    const base = transform === 'none' ? '' : transform;
    const selected = data.selected.includes(index);
    const deck = find(`[data-deck="${data.player}"]`);
    const deckBox = deck ? box(deck) : target;
    const from = `translate(${deckBox.x - target.x}px,${deckBox.y - target.y}px) scale(.1) rotate(${number('--structure-deal-rotation')}deg)`;
    const enter = step.kind === 'mulliganDeal' || step.kind === 'discoverEnter' || step.kind === 'mulliganReplace' && selected;
    if (enter) {
      const duration = ANIMATION_MS[step.kind as 'mulliganDeal' | 'discoverEnter' | 'mulliganReplace'] * factor;
      const origin = step.kind === 'discoverEnter' ? `translateY(${reduced ? 0 : number('--structure-enter-shift')}px) scale(.7)` : from;
      play(card, reduced ? [{ opacity: 0 }, { opacity: 1 }]
        : [{ transform: origin, opacity: 0 }, { transform: base, opacity: 1 }], duration,
      step.kind === 'mulliganDeal' ? index * ANIMATION_MS.mulliganStagger * factor : 0);
    } else if (step.kind === 'mulliganReturn' && selected) {
      play(card, reduced ? [{ opacity: 1 }, { opacity: 0 }]
        : [{ transform: base, opacity: 1 }, { transform: from, opacity: 0 }], step.duration);
    } else if (step.kind === 'mulliganSettle' || step.kind === 'discoverPick') {
      if (step.kind === 'discoverPick' && !selected) {
        play(card, [{ opacity: 1 }, { opacity: 0 }], ANIMATION_MS.discoverDismiss * factor);
        return;
      }
      if (!entry) return;
      const to = handTarget(data.player, entry.cardId, entry.instanceId);
      play(card, reduced ? [{ opacity: 1 }, { opacity: 0 }]
        : [{ transform: base, opacity: 1 }, { transform: `translate(${to.x - target.x}px,${to.y - target.y}px) scale(${to.width / card.offsetWidth},${to.height / card.offsetHeight}) rotate(0deg)`, opacity: 1 }], step.duration);
    }
  });
  if (step.kind === 'mulliganSettle' || step.kind === 'discoverPick') {
    const overlay = history;
    if (overlay) {
      for (const element of Array.from(overlay.querySelectorAll<HTMLElement>('h1,.mulligan-confirm'))) play(element, [{ opacity: 1 }, { opacity: 0 }], step.duration);
    }
  }
  const effect = find('[data-structure-flight]');
  if (effect && ['coinToss', 'coinFly', 'discoverAuto', 'discoverFly'].includes(step.kind)) {
    const width = number('--card-width-logical'), height = number('--card-height-logical');
    const hero = find(`[data-character="hero-${data.player}-"]`);
    const center = { x: scene.clientWidth / 2, y: scene.clientHeight / 2 };
    const origin = step.kind.startsWith('discover') && hero ? box(hero) : center;
    place(effect, origin.x, origin.y, width, height);
    if (step.kind === 'coinToss') {
      const coin = effect.querySelector<HTMLElement>('.structure-coin');
      const card = effect.querySelector<HTMLElement>('.structure-flight-card');
      if (coin) play(coin, reduced ? [{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }]
        : [{ transform: 'translateY(0) rotateY(0deg) scale(.5)', opacity: 0 },
          { transform: `translateY(${-number('--structure-coin-lift')}px) rotateY(720deg) scale(1)`, opacity: 1, offset: .45 },
          { transform: 'translateY(0) rotateY(1440deg) scale(1)', opacity: 1, offset: .75 },
          { transform: 'rotateY(1620deg) scale(.6)', opacity: 0 }], step.duration);
      if (card) play(card, [{ opacity: 0, transform: 'scale(.8)' }, { opacity: 0, offset: .75 }, { opacity: 1, transform: 'scale(1)' }], step.duration);
    } else if (step.kind === 'discoverAuto') {
      play(effect, [{ opacity: 0, transform: 'scale(.2)' }, { opacity: 1, transform: 'scale(.6)' }, { opacity: 0, transform: 'scale(.8)' }], step.duration);
    } else {
      const entry = data.cards[0]!, to = handTarget(data.player, entry.cardId, entry.instanceId);
      play(effect, reduced ? [{ opacity: 1 }, { opacity: 0 }]
        : [{ transform: `translate(0,0) scale(${step.kind === 'coinFly' ? 1 : .5})`, opacity: 1 },
          { transform: `translate(${to.x - origin.x}px,${to.y - origin.y}px) scale(${to.width / width},${to.height / height})`, opacity: 1 }], step.duration);
    }
  }
  animateMatchEnd(g, step, reduced);
  return g.stop;
}
