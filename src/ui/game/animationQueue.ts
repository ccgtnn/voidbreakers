import { mechanicItem, type MechanicItem } from './animationMechanics';
import { catalog } from './catalog';
import type { MatchEvent } from '../../engine/index';
import type { EntityRef } from '../../effects/index';

// Milliseconds: mechanics, flight staggering and idle sleep share the same motion factor.
export const ANIMATION_MS = {
  freeze: 300, thaw: 250, shieldPop: 300, shieldGain: 250, smoke: 250, taunt: 250,
  statusFlash: 200, draw: 450, drawStagger: 120, burn: 600, fatigue: 250,
  projectile: 350, wave: 500, power: 250, armor: 250, weaponBreak: 350, sleep: 1500,
  attack: 350, impact: 500, death: 450, summon: 300,
  move: 150, banner: 800, botPause: 700 } as const;
export const motionFactor = (reduced: boolean) => reduced ? .2 : 1;
export type AnimationItem =
  | { kind: 'attack'; event: Extract<MatchEvent, { type: 'attackDeclared' | 'attackCompleted' }> }
  | { kind: 'impact'; event: Extract<MatchEvent, { type: 'heroDamaged' | 'minionDamaged' | 'healed' }> }
  | { kind: 'death'; event: Extract<MatchEvent, { type: 'minionDied' }> }
  | { kind: 'summon'; event: Extract<MatchEvent, { type: 'minionSummoned' }> }
  | MechanicItem;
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
export function buildAnimationQueue(events: readonly MatchEvent[], reduced = false): AnimationStep[] {
  const steps: AnimationStep[] = [];
  let wave = false;
  for (const [index, event] of events.entries()) {
    if (event.type === 'spellResolved' || event.type === 'minionDied' || event.type === 'minionSummoned') wave = false;
    const visual = item(event) ?? mechanicItem(event, events.slice(index + 1), catalog);
    if (!visual) continue;
    const previous = steps.at(-1);
    const factor = motionFactor(reduced);
    if (visual.kind === 'wave') wave = true;
    if (wave && previous?.kind === 'wave' && (visual.kind === 'impact' || 'status' in visual.event)) {
      previous.items.push(visual);
      continue;
    }
    const flight = visual.kind === 'draw' || visual.kind === 'burn';
    if (previous && (previous.kind === visual.kind || (flight && ['draw', 'burn'].includes(previous.kind)))) {
      if ((visual.kind === 'draw' || visual.kind === 'burn')) {
        visual.delay = previous.items.length * ANIMATION_MS.drawStagger * factor;
        previous.duration = Math.max(previous.duration, visual.delay + ANIMATION_MS[visual.kind] * factor);
      }
      previous.items.push(visual);
    } else steps.push({ kind: visual.kind, items: [visual], duration: ANIMATION_MS[visual.kind] * factor });
  }
  // A following phase already gives neighbours time to move. A final death needs its own layout window.
  if (steps.at(-1)?.kind === 'death') steps.push({ kind: 'move', items: [], duration: ANIMATION_MS.move * motionFactor(reduced) });
  return steps;
}
export function animationTarget(item: AnimationItem): EntityRef {
  switch (item.kind) {
    case 'attack': return item.event.attacker;
    case 'impact': return item.event.type === 'heroDamaged' ? { kind: 'hero', player: item.event.player } : item.event.target;
    case 'death': return { kind: 'minion', player: item.event.player, instanceId: item.event.instanceId };
    case 'summon': return item.event.target;
    default:
      if ('status' in item.event) return item.event.target;
      if (item.kind === 'projectile') return item.event.target!;
      return { kind: 'hero', player: item.event.player };
  }
}
export const characterKey = (ref: EntityRef) => `${ref.kind}-${ref.player}-${ref.instanceId ?? ''}`;
