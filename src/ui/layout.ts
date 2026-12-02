export type BattleLayout = 'desktop' | 'phone';

export function selectBattleLayout(
  width: number, height: number, isTouch: boolean,
): BattleLayout {
  return isTouch || width / height > 2.05 ? 'phone' : 'desktop';
}

export function isPortrait(width: number, height: number): boolean {
  return height > width;
}

export function calculateSceneScale(
  width: number, height: number, sceneWidth: number, sceneHeight: number,
): number {
  if (width <= 0 || height <= 0 || sceneWidth <= 0 || sceneHeight <= 0) return 0;
  return Math.min(width / sceneWidth, height / sceneHeight);
}
