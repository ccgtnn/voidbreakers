import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import * as ai from '../../src/ai/index';
import { act, actions, animationBusy, animationStep, botBusy, canOpenSettings, goToMenu, inputBusy,
  match, newMatch, retainBoardMotion, shown, shownViewer, skipAnimations, viewer } from '../../src/ui/game/store';
import { turnExpired } from '../../src/ui/game/turnTimerState';
import { setSettingsOpen } from '../../src/ui/game/settingsPanelState';
import { createTurnTimeout } from '../../src/ui/game/turnTimeout';
import { createControls } from '../../src/ui/game/controls';
import { catalog } from '../../src/ui/game/catalog';
import { humanPosition } from './nonblockingFixture';
import { setAllSpeeds } from './speedFixture';

beforeEach(() => { vi.useFakeTimers(); setAllSpeeds(1); });
afterEach(() => { goToMenu(); setAllSpeeds(.4); vi.restoreAllMocks(); expect(vi.getTimerCount()).toBe(0); vi.useRealTimers(); });
it('ends the old hot-seat side immediately but keeps its presentation/viewer until the entire tail finishes', () => {
  const f = humanPosition(['warrior-08', 'warrior-08']);
  expect(f.play(0)).toBe(true); expect(f.play(1)).toBe(true);
  const oldViewer = shownViewer.value;
  expect(act({ type: 'endTurn', player: f.player })).toBe(true);
  const final = match.value;
  expect(viewer.value).not.toBe(oldViewer); expect(shownViewer.value).toBe(oldViewer);
  expect(inputBusy.value).toBe(true);
  expect(act({ type: 'endTurn', player: f.player })).toBe(false);
  const scope = effectScope(), controls = scope.run(() => createControls())!;
  expect(controls.isBlocked.value).toBe(true);
  vi.advanceTimersByTime(250); expect(shownViewer.value).toBe(oldViewer);
  const release = retainBoardMotion(); vi.runAllTimers();
  expect(animationBusy.value).toBe(true); expect(shownViewer.value).toBe(oldViewer);
  release(); vi.runAllTimers(); expect(shown.value).toBe(final); expect(shownViewer.value).toBe(viewer.value);
  scope.stop();
});
it('keeps bot decisions behind a human FIFO and its final FLIP after endTurn', () => {
  newMatch('bot'); skipAnimations(); vi.runAllTimers();
  expect(act({ type: 'mulligan', player: viewer.value, replace: [] })).toBe(true);
  skipAnimations(); vi.runAllTimers();
  const player = viewer.value;
  const scope = effectScope();
  // Real hero power dispatch creates the first packet without a custom engine/catalog.
  match.value.players[player].manaCrystals = 10; match.value.players[player].manaSpent = 0;
  const power = actions.value.find(a => a.type === 'heroPower')!;
  expect(act(power)).toBe(true);
  expect(act({ type: 'endTurn', player })).toBe(true);
  const choose = vi.spyOn(ai, 'chooseAction').mockReturnValue({ type: 'endTurn', player: 0 });
  const release = retainBoardMotion(); vi.advanceTimersByTime(10000);
  expect(animationBusy.value).toBe(true); expect(botBusy.value).toBe(true);
  expect(choose).not.toHaveBeenCalled(); expect(canOpenSettings.value).toBe(false);
  release();
  for (let i = 0; i < 30 && animationBusy.value; i++) {
    vi.advanceTimersByTime(50);
    if (animationBusy.value) expect(choose).not.toHaveBeenCalled();
  }
  vi.advanceTimersByTime(750); expect(choose).toHaveBeenCalled(); scope.stop();
});
it('preserves settings/timeout gates and lets timeout wait for the entire tail', () => {
  const f = humanPosition(['warrior-08', 'warrior-08']);
  expect(f.play(0)).toBe(true); expect(f.play(1)).toBe(true);
  expect(canOpenSettings.value).toBe(false);
  setSettingsOpen(true); expect(act({ type: 'endTurn', player: f.player })).toBe(false); setSettingsOpen(false);
  turnExpired.value = true; expect(act({ type: 'endTurn', player: f.player })).toBe(false);
  const send = vi.fn(() => true);
  const timeout = createTurnTimeout({ read: () => match.value, catalog, isAnimating: () => animationBusy.value,
    isCurrent: () => true, cancelSelection: () => {}, act: send, random: () => 0, onFailure: vi.fn() });
  timeout.start(); vi.advanceTimersByTime(499); expect(send).not.toHaveBeenCalled();
  skipAnimations(); vi.advanceTimersByTime(50); expect(send).toHaveBeenCalledOnce(); timeout.stop();
});
it('reset destroys every accumulated human packet', () => {
  const f = humanPosition(['warrior-08', 'warrior-08']);
  expect(f.play(0)).toBe(true); expect(f.play(1)).toBe(true);
  const release = retainBoardMotion();
  newMatch('hot-seat'); const fresh = match.value;
  release(); vi.runAllTimers(); expect(shown.value).toBe(fresh); expect(animationBusy.value).toBe(false);
});
