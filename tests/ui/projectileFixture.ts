import { vi } from 'vitest';

export interface Motion { name: string; frames: Keyframe[]; duration: number; cancel: ReturnType<typeof vi.fn> }
export function projectileScene(player = 0, kind = 'hero', viewport = [1920, 1080], targetPlayer = 1 - player) {
  const calls: Motion[] = [];
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const style = () => ({ left: '', top: '', width: '', height: '', setProperty: vi.fn() });
  const node = (name: string) => ({
    style: style(),
    animate: (frames: Keyframe[], options: { duration: number }) => {
      const timer = setTimeout(() => timers.delete(timer), options.duration);
      timers.add(timer);
      const cancel = vi.fn(() => { clearTimeout(timer); timers.delete(timer); });
      calls.push({ name, frames, duration: options.duration, cancel });
      return { cancel };
    },
  });
  const charge = node('charge'), flight = node('flight'), contact = node('contact');
  const particles = Array.from({ length: 4 }, (_, i) => node(`particle-${i}`));
  const children: Record<string, ReturnType<typeof node>[]> = {
    '.projectile-charge': [charge], '.projectile-flight': [flight], '.projectile-contact': [contact],
    '.projectile-particle': particles,
    '.projectile-charge, .projectile-flight, .projectile-contact': [charge, flight, contact],
  };
  const effect = { ...node('effect'), querySelector: (s: string) => children[s]?.[0],
    querySelectorAll: (s: string) => children[s] ?? [] };
  const scale = viewport[0]! / 1920;
  const origin = { x: 900, y: player === 0 ? 900 : 180 };
  const target = { x: kind === 'hero' ? 900 : 1250, y: targetPlayer === 0 ? 900 : 180 };
  const anchor = (point: { x: number; y: number }) => ({
    getBoundingClientRect: () => ({ left: 17 + (point.x - 50) * scale, top: 23 + (point.y - 50) * scale,
      width: 100 * scale, height: 100 * scale }),
  });
  const scene = { clientWidth: 1920, append: vi.fn(),
    getBoundingClientRect: () => ({ left: 17, top: 23, width: viewport[0], height: viewport[1] }),
    querySelector: (selector: string) => selector === '[data-mechanic="0"]' ? effect
      : selector === `[data-character="hero-${player}-"]` ? anchor(origin) : anchor(target),
  };
  vi.stubGlobal('document', { createElement: () => ({ style: {}, remove: vi.fn() }) });
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: (name: string) =>
    name === '--projectile-size' ? '28' : '20' }));
  return { scene: scene as unknown as HTMLElement, calls, effect, flight, contact, origin, target };
}
