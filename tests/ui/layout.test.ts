import { describe, expect, it } from 'vitest';
import { calculateSceneScale, selectBattleLayout } from '../../src/ui/layout';

describe('battle layout selection by window aspect ratio', () => {
  it.each([
    [1920, 1080, 'desktop'],
    [1080, 1920, 'desktop'],
    [2160, 1080, 'desktop'],
    [2161, 1080, 'phone'],
    [2520, 1080, 'phone'],
    [844, 390, 'phone'],
    [2560, 1440, 'desktop'],
  ] as const)('%i × %i selects %s', (width, height, layout) => {
    expect(selectBattleLayout(width, height)).toBe(layout);
  });
});

describe('logical scene scaling', () => {
  it.each([
    [1920, 1080, 1920, 1080, 1],
    [960, 540, 1920, 1080, 0.5],
    [1280, 1024, 1920, 1080, 2 / 3],
    [2560, 1080, 1920, 1080, 1],
    [3840, 2160, 1920, 1080, 2],
    [1260, 540, 2520, 1080, 0.5],
    [844, 390, 2520, 1080, 844 / 2520],
    [3000, 1080, 2520, 1080, 1],
    [0, 1080, 1920, 1080, 0],
    [1920, 0, 1920, 1080, 0],
    [1920, 1080, 0, 1080, 0],
    [1920, 1080, 1920, 0, 0],
  ])('%i × %i fits scene %i × %i', (width, height, sw, sh, scale) => {
    expect(calculateSceneScale(width, height, sw, sh)).toBeCloseTo(scale);
  });
});
