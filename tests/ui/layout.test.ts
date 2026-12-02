import { describe, expect, it } from 'vitest';
import { calculateSceneScale, isPortrait, selectBattleLayout } from '../../src/ui/layout';

describe('battle layout selection by primary pointer and window aspect ratio', () => {
  it.each([
    [1920, 950, false, 'desktop'],
    [2520, 1080, false, 'phone'],
    [1600, 900, true, 'phone'],
    [1920, 1080, false, 'desktop'],
    [1080, 1920, false, 'desktop'],
    [2161, 1080, false, 'desktop'],
    [2050, 1000, false, 'desktop'],
    [2051, 1000, false, 'phone'],
    [2049, 1000, false, 'desktop'],
    [900, 1600, true, 'phone'],
    [844, 390, true, 'phone'],
    [2520, 1080, true, 'phone'],
    [1000, 1000, true, 'phone'],
  ] as const)('%i × %i, touch=%s selects %s', (width, height, isTouch, layout) => {
    expect(selectBattleLayout(width, height, isTouch)).toBe(layout);
  });
});

describe('portrait orientation', () => {
  it.each([
    [900, 1600, true],
    [1600, 900, false],
    [1000, 1000, false],
    [1000, 1001, true],
    [1001, 1000, false],
  ] as const)('%i × %i is portrait: %s', (width, height, portrait) => {
    expect(isPortrait(width, height)).toBe(portrait);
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
