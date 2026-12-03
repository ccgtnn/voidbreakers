import { expect, test } from 'vitest';
import { memorySettings, parseSettings } from '../../src/meta/index';
import { createPlayerSettings } from '../../src/ui/game/playerSettings';

test('timer toggle saves immediately and is loaded by a new settings controller', () => {
  const storage = memorySettings();
  const controller = createPlayerSettings(storage);
  expect(controller.settings.value.turnTimer.enabled).toBe(true);
  controller.setTurnTimer(false);
  expect(parseSettings(storage.load()).turnTimer.enabled).toBe(false);
  expect(createPlayerSettings(storage).settings.value.turnTimer.enabled).toBe(false);
  controller.setTurnTimer(true);
  expect(createPlayerSettings(storage).settings.value.turnTimer.enabled).toBe(true);
  expect(controller.settings.value.sound.volume).toBe(0.7);
});
