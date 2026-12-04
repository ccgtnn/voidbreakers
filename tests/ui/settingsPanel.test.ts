import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';
import SettingsPanel from '../../src/ui/components/SettingsPanel.vue';
import { act, animationBusy, animationPaused, botBusy, canOpenSettings, goToMenu, match, newMatch,
  presentChoice, retainBoardMotion, skipAnimations, viewer } from '../../src/ui/game/store';
import { settingsOpen } from '../../src/ui/game/settingsPanelState';
import { createSandboxSession } from '../../src/ui/sandbox/session';
import { scenes } from '../../src/ui/sandbox/scenes';
import { mountSettings } from './settingsFixture';

let mounted: ReturnType<typeof mountSettings>;
beforeEach(() => { vi.useFakeTimers(); mounted = mountSettings(); });
afterEach(() => {
  mounted.app.unmount(); goToMenu();
  expect(settingsOpen.value).toBe(false); expect(vi.getTimerCount()).toBe(0);
  vi.restoreAllMocks(); vi.useRealTimers();
});
it.each(['animation', 'bot'] as const)('disables markup and rejects a stale open handler during %s', async busy => {
  newMatch(busy === 'bot' ? 'bot' : 'hot-seat');
  if (busy === 'bot') {
    skipAnimations(); vi.runAllTimers();
    expect(act({ type: 'mulligan', player: viewer.value, replace: [] })).toBe(true);
    skipAnimations(); vi.runAllTimers();
    expect(act({ type: 'endTurn', player: match.value.activePlayer })).toBe(true);
    skipAnimations(); vi.advanceTimersByTime(50);
    expect(botBusy.value).toBe(true); expect(animationBusy.value).toBe(false);
  }
  else presentChoice();
  const html = await renderToString(createSSRApp(SettingsPanel));
  expect(html.match(/<button[^>]*>/)?.[0]).toContain('disabled');
  await mounted.api.show();
  expect(settingsOpen.value).toBe(false); expect(mounted.closeFocus).not.toHaveBeenCalled();
});
it('keeps settings unavailable until the last actual FLIP hold releases', async () => {
  newMatch('hot-seat'); presentChoice();
  const release = retainBoardMotion(); vi.advanceTimersByTime(10000);
  expect(animationBusy.value).toBe(true); await mounted.api.show();
  expect(settingsOpen.value).toBe(false);
  release(); expect(canOpenSettings.value).toBe(true);
  await mounted.api.show(); expect(settingsOpen.value).toBe(true);
});
it.each(['cross', 'backdrop', 'Escape'])('closes safely via %s and can reopen', async path => {
  await mounted.api.show(); await mounted.api.show();
  expect(settingsOpen.value).toBe(true); expect(mounted.closeFocus).toHaveBeenCalledOnce();
  expect(animationPaused.value).toBe(false);
  if (path === 'Escape') {
    const stopPropagation = vi.fn();
    mounted.api.trap({ key: 'Escape', stopPropagation } as unknown as KeyboardEvent);
    expect(stopPropagation).toHaveBeenCalledOnce();
  } else mounted.api.close(); // Both existing template bindings use this handler.
  expect(settingsOpen.value).toBe(false); expect(mounted.gearFocus).toHaveBeenCalledOnce();
  await mounted.api.show(); expect(settingsOpen.value).toBe(true);
});
it.each(['reset', 'unmount'])('%s invalidates deferred focus from an unfinished open', async action => {
  const opening = mounted.api.show();
  if (action === 'reset') newMatch('hot-seat'); else mounted.app.unmount();
  await opening;
  expect(settingsOpen.value).toBe(false); expect(mounted.closeFocus).not.toHaveBeenCalled();
});
it('ignores deferred focus from an earlier open when closing and reopening in one tick', async () => {
  const first = mounted.api.show(); mounted.api.close(); const second = mounted.api.show();
  await Promise.all([first, second]);
  expect(settingsOpen.value).toBe(true); expect(mounted.closeFocus).toHaveBeenCalledOnce();
});
it('uses animationBusy on effects.html and creates no game clocks', async () => {
  const session = createSandboxSession(scenes[0]!);
  await mounted.api.show(); expect(vi.getTimerCount()).toBe(0);
  mounted.api.close(); session.play();
  expect(animationBusy.value).toBe(true); expect(botBusy.value).toBe(false);
  await mounted.api.show(); expect(settingsOpen.value).toBe(false);
  session.reset(); await mounted.api.show();
  expect(settingsOpen.value).toBe(true); expect(vi.getTimerCount()).toBe(0);
  session.close();
});
