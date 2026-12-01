export const SAVE_VERSION = 1;

export interface Save {
  version: number;
  data: unknown;
}

export interface Migration {
  fromVersion: number;
  migrate: (save: Save) => Save;
}

export const migrations: readonly Migration[] = [];

/** Each migration must advance exactly one schema version without mutating its input. */
export function migrate(save: Save, steps: readonly Migration[] = migrations): Save {
  if (!Number.isInteger(save.version) || save.version < 0 || save.version > SAVE_VERSION) {
    throw new Error('Unsupported save version');
  }
  let current = structuredClone(save);
  while (current.version < SAVE_VERSION) {
    const step = steps.find((entry) => entry.fromVersion === current.version);
    if (!step) throw new Error(`Missing migration from version ${current.version}`);
    const next = step.migrate(current);
    if (next.version !== current.version + 1) {
      throw new Error('Migration must advance exactly one version');
    }
    current = next;
  }
  return current;
}
