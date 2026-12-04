import { vi } from 'vitest';
import { ready, play, summon } from './animationFixture';
import type { PlayerId } from '../../src/engine/index';
import type { AnimationStep } from '../../src/ui/game/animationQueue';

export function waveMatch(players: PlayerId[] = [1], count = 3, player: PlayerId = 0) {
  const before = ready(); before.activePlayer = player;
  const targets = players.flatMap(side => Array.from({ length: count }, () => summon(before, side, 'neutral-18')));
  const result = play(before, players.length === 2 ? 'warrior-03' : 'mage-14');
  return { before, ...result, targets };
}
export function waveScene(step: AnimationStep) {
  const calls: { name: string; frames: Keyframe[]; duration: number; delay: number; cancel: ReturnType<typeof vi.fn> }[] = [];
  const node = (name: string) => ({
    style: { left: '', top: '', width: '', height: '', setProperty: vi.fn() },
    getBoundingClientRect: () => ({ left: 500, top: 300, width: 100, height: 100 }),
    querySelectorAll: (_selector: string): unknown[] => [],
    animate: (frames: Keyframe[], options: { duration: number; delay?: number }) => {
      const timer = setTimeout(() => {}, options.duration + (options.delay ?? 0));
      const cancel = vi.fn(() => clearTimeout(timer));
      calls.push({ name, frames, duration: options.duration, delay: options.delay ?? 0, cancel });
      return { cancel };
    },
  });
  const halves = [0, 1].map(player => {
    const nodes = { '.wave-boundary': node(`boundary-${player}`), '.wave-front': node(`front-${player}`), '.wave-flash': node(`flash-${player}`) };
    const particles = Array.from({ length: 6 }, (_, i) => node(`particle-${player}-${i}`));
    return { ...node(`half-${player}`), dataset: { wavePlayer: `${player}` },
      querySelector: (selector: string) => nodes[selector as keyof typeof nodes],
      querySelectorAll: () => particles };
  });
  const wave = step.items.find(i => i.kind === 'wave');
  const selected = wave?.kind === 'wave' ? halves.filter(h => wave.players.includes(Number(h.dataset.wavePlayer))) : [];
  const effects = step.items.map((item, i) => item.kind === 'impact' ? undefined : item.kind === 'wave'
    ? { ...node(`wave-${i}`), querySelectorAll: () => selected } : node(`status-${i}`));
  const scene = { clientWidth: 1920, append: vi.fn(), style: { setProperty: vi.fn() },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1920, height: 1080 }),
    querySelector: (selector: string) => selector.startsWith('[data-mechanic=')
      ? effects[Number(/"(\d+)"/.exec(selector)![1])] : node('anchor'),
  };
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: (name: string) =>
    ({ '--table-x': '200', '--table-y': '150', '--table-width': '1400', '--table-height': '700' })[name] ?? '10' }));
  vi.stubGlobal('document', { createElement: () => ({ style: {}, remove: vi.fn() }) });
  return { scene: scene as unknown as HTMLElement, calls, halves };
}
