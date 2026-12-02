export type BattleLayout = 'desktop' | 'phone';

export function selectBattleLayout(width: number, height: number): BattleLayout {
  return width > height * 2 ? 'phone' : 'desktop';
}

export function calculateSceneScale(
  width: number, height: number, sceneWidth: number, sceneHeight: number,
): number {
  if (width <= 0 || height <= 0 || sceneWidth <= 0 || sceneHeight <= 0) return 0;
  return Math.min(width / sceneWidth, height / sceneHeight);
}
