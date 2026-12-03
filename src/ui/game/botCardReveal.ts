import { ANIMATION_MS, motionFactor, speedDuration } from './animationTiming';

/** Shared by the queue and WAAPI. Reading is never reduced by motion preferences. */
export function botRevealPhases(reduced: boolean, speed = 1) {
  const enter = ANIMATION_MS.botRevealEnter * motionFactor(reduced, speed);
  const hold = speedDuration(ANIMATION_MS.botRevealHold, speed);
  const exit = ANIMATION_MS.botRevealExit * motionFactor(reduced, speed);
  return { enter, hold, exit, duration: enter + hold + exit };
}
interface Box { x: number; y: number; width: number; height: number }
interface RevealLayout {
  sceneWidth: number; sceneHeight: number; width: number; height: number;
  scale: number; gap: number; offsetX: number; offsetY: number; margin: number; shift: number;
}
/** Logical scene coordinates; reserve the complete entrance trajectory at every edge. */
export function botRevealPosition(hero: Box, layout: RevealLayout) {
  const { width, height, scale, margin, shift } = layout;
  const halfWidth = width * scale / 2, halfHeight = height * scale / 2;
  const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
  return {
    x: clamp(hero.x + hero.width / 2 + layout.gap + halfWidth + layout.offsetX,
      margin + halfWidth, layout.sceneWidth - margin - halfWidth),
    y: clamp(hero.y + layout.offsetY, margin + halfHeight + Math.max(0, -shift),
      layout.sceneHeight - margin - halfHeight - Math.max(0, shift)),
  };
}
export function botRevealFrames(phases: ReturnType<typeof botRevealPhases>, scale: number, shift: number): Keyframe[] {
  const visible = `translateY(0) scale(${scale})`;
  return [
    { transform: `translateY(${shift}px) scale(${scale})`, opacity: 0, easing: 'ease-in-out' },
    { transform: visible, opacity: 1, offset: phases.enter / phases.duration },
    { transform: visible, opacity: 1, easing: 'ease-in-out', offset: (phases.enter + phases.hold) / phases.duration },
    { transform: visible, opacity: 0 },
  ];
}
