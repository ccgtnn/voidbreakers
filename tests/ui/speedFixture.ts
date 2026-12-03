import { ANIMATION_GROUPS, type AnimationSpeeds } from '../../src/ui/game/animationSpeed';
import { playerSettings } from '../../src/ui/game/playerSettings';
export const uniformSpeeds = (speed: number): AnimationSpeeds =>
  ({ combat: speed * 10, effects: speed * 10, choices: speed * 10, service: speed * 10 });
export function setAllSpeeds(speed: number) {
  for (const group of Object.keys(ANIMATION_GROUPS) as (keyof AnimationSpeeds)[]) {
    playerSettings.setAnimationSpeed(group, speed * 10);
  }
}
