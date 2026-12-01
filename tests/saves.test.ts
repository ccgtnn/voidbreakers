import { expect, test } from 'vitest';
import { migrate, migrations, SAVE_VERSION } from '../src/meta/index';

test('the initial migration registry is empty', () => {
  expect(migrations).toEqual([]);
  expect(SAVE_VERSION).toBe(1);
});

test('an old save runs all migrations up to the current version', () => {
  const visited: number[] = [];
  const steps = Array.from({ length: SAVE_VERSION }, (_, version) => ({
    fromVersion: version,
    migrate: (save: { version: number; data: unknown }) => {
      visited.push(save.version);
      return { ...save, version: version + 1 };
    },
  }));
  const input = { version: 0, data: { marker: true } };
  expect(migrate(input, steps)).toEqual({ ...input, version: SAVE_VERSION });
  expect(visited).toEqual(steps.map((step) => step.fromVersion));
  expect(input.version).toBe(0);
});

test('current saves are copied and unsupported or missing migrations fail', () => {
  const save = { version: SAVE_VERSION, data: {} };
  expect(migrate(save)).toEqual(save);
  expect(migrate(save)).not.toBe(save);
  expect(() => migrate({ version: 0, data: {} })).toThrow('Missing migration');
  expect(() => migrate({ version: SAVE_VERSION + 1, data: {} })).toThrow();
  expect(() => migrate({ version: 0, data: {} }, [
    { fromVersion: 0, migrate: (value) => value },
  ])).toThrow('exactly one version');
});
