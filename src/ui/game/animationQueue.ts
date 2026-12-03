import { mechanicItem, type MechanicItem } from './animationMechanics';
import { cardShow, playedSummon, castTarget, type AnimationContext, type CastItem, type PlayedSummon } from './castSteps';
import { splitArmor } from './armorSteps';
import { catalog } from './catalog';
import type { MatchEvent } from '../../engine/index';
import type { EntityRef } from '../../effects/index';

// Milliseconds: mechanics, flight staggering and idle sleep share the same motion factor.
export const ANIMATION_MS = {
  freeze: 300, thaw: 250, shieldPop: 300, shieldGain: 250, smoke: 250, taunt: 250,
  statusFlash: 200, draw: 450, drawStagger: 120, burn: 600, fatigue: 250,
  projectile: 350, wave: 500, power: 250, armor: 250, weaponBreak: 350, sleep: 1500,
// Cast preview precedes travel; legendary hand landings have a longer impact window.
  castShow: 400, landing: 450, legendaryLanding: 700, armorHit: 300,
  attack: 350, impact: 500, death: 450, summon: 300,
  move: 150, banner: 800, botPause: 700 } as const;
export const motionFactor = (reduced: boolean) => reduced ? .2 : 1;
export type AnimationItem =
  | { kind: 'attack'; event: Extract<MatchEvent, { type: 'attackDeclared' | 'attackCompleted' }> }
  | { kind: 'impact'; event: Extract<MatchEvent, { type: 'heroDamaged' | 'minionDamaged' | 'healed' }> }
  | { kind: 'death'; event: Extract<MatchEvent, { type: 'minionDied' }> }
  | ({ kind: 'summon'; event: Extract<MatchEvent, { type: 'minionSummoned' }> } & PlayedSummon)
  | MechanicItem | CastItem;
export interface AnimationStep { kind: AnimationItem['kind'] | 'move'; items: AnimationItem[]; duration: number }
function item(event: MatchEvent): AnimationItem | undefined {
  switch (event.type) {
    case 'attackDeclared': return { kind: 'attack', event };
    case 'heroDamaged': case 'minionDamaged': case 'healed':
      return event.amount > 0 ? { kind: 'impact', event } : undefined;
    case 'minionDied': return { kind: 'death', event };
    case 'minionSummoned': return { kind: 'summon', event };
    default: return undefined;
  }
}
/** Bookkeeping is zero-duration. Adjacent visual phases run their events in parallel. */
export function buildAnimationQueue(events: readonly MatchEvent[], reduced = false, context: AnimationContext = {}): AnimationStep[] {
  const steps: AnimationStep[] = [];
  const factor = motionFactor(reduced);
  let wave = false;
  function append(visual: AnimationItem) {
    const previous = steps.at(-1);
    const duration = (visual.kind === 'summon' && visual.played
      ? ANIMATION_MS[visual.entrance === 'legendary' ? 'legendaryLanding' : 'landing'] : ANIMATION_MS[visual.kind]) * factor;
    if (visual.kind === 'wave') wave = true;
    if (wave && previous?.kind === 'wave' && (visual.kind === 'impact' || 'status' in visual.event)) {
      previous.items.push(visual); return;
    }
    const flight = visual.kind === 'draw' || visual.kind === 'burn';
    const landing = visual.kind === 'summon' && (visual.played || previous?.items.some(i => i.kind === 'summon' && i.played));
    const repeatedArmor = visual.kind === 'armorHit' && previous?.items.some(i => i.kind === 'armorHit' && i.event.player === visual.event.player);
    if (previous && !landing && !repeatedArmor && visual.kind !== 'castShow'
      && (previous.kind === visual.kind || (flight && ['draw', 'burn'].includes(previous.kind)))) {
      if (visual.kind === 'draw' || visual.kind === 'burn') visual.delay = previous.items.length * ANIMATION_MS.drawStagger * factor;
      previous.duration = Math.max(previous.duration, duration + ('delay' in visual ? visual.delay : 0));
      previous.items.push(visual);
    } else steps.push({ kind: visual.kind, items: [visual], duration });
  }
  for (const [index, part] of splitArmor(events, context).entries()) {
    if (part.armor) append(part.armor);
    const event = part.event;
    if (!event) continue;
    if (event.type === 'spellResolved' || event.type === 'minionDied' || event.type === 'minionSummoned') wave = false;
    const show = cardShow(event, context);
    if (show) append(show);
    const visual = item(event) ?? mechanicItem(event, events.slice(index + 1), catalog);
    if (!visual) continue;
    if (visual.kind === 'summon') Object.assign(visual, playedSummon(visual.event, events, context));
    append(visual);
  }
  if (steps.at(-1)?.kind === 'death') steps.push({ kind: 'move', items: [], duration: ANIMATION_MS.move * factor });
  return steps;
}
export function animationTarget(item: AnimationItem): EntityRef {
  switch (item.kind) {
    case 'attack': return item.event.attacker;
    case 'impact': return item.event.type === 'heroDamaged' ? { kind: 'hero', player: item.event.player } : item.event.target;
    case 'death': return { kind: 'minion', player: item.event.player, instanceId: item.event.instanceId };
    case 'summon': return item.event.target;
    case 'armorHit': case 'castShow': return castTarget(item);
    default:
      if ('status' in item.event) return item.event.target;
      if (item.kind === 'projectile') return item.event.target!;
      return { kind: 'hero', player: item.event.player };
  }
}
export const characterKey = (ref: EntityRef) => `${ref.kind}-${ref.player}-${ref.instanceId ?? ''}`;
