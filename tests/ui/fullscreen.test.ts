import { afterEach, expect, it, vi } from 'vitest';
import { enterPhoneFullscreen } from '../../src/ui/fullscreen';

afterEach(() => vi.unstubAllGlobals());

function platform(fullscreen = false, standalone = false, ios = false) {
  const requestFullscreen = vi.fn(async () => {});
  const lock = vi.fn(async (_orientation: string) => {});
  vi.stubGlobal('document', { fullscreenElement: fullscreen ? {} : null, documentElement: { requestFullscreen } });
  vi.stubGlobal('window', { matchMedia: () => ({ matches: standalone }) });
  vi.stubGlobal('navigator', { standalone: ios });
  vi.stubGlobal('screen', { orientation: { lock } });
  return { requestFullscreen, lock };
}

it('requests fullscreen then landscape in a regular browser', async () => {
  const p = platform();
  await enterPhoneFullscreen();
  expect(p.requestFullscreen).toHaveBeenCalledOnce();
  expect(p.lock).toHaveBeenCalledExactlyOnceWith('landscape');
});

it.each([[true, false, false], [false, true, false], [false, false, true]])(
  'skips an existing fullscreen or installed app (%s, %s, %s)', async (full, app, ios) => {
    const p = platform(full, app, ios);
    await enterPhoneFullscreen();
    expect(p.requestFullscreen).not.toHaveBeenCalled();
    expect(p.lock).not.toHaveBeenCalled();
  },
);

it('silently handles rejected and missing fullscreen/orientation APIs', async () => {
  const p = platform();
  p.requestFullscreen.mockRejectedValue(new Error('denied'));
  p.lock.mockRejectedValue(new Error('unsupported'));
  await expect(enterPhoneFullscreen()).resolves.toBeUndefined();
  vi.stubGlobal('document', { documentElement: {} });
  vi.stubGlobal('screen', {});
  await expect(enterPhoneFullscreen()).resolves.toBeUndefined();
});
