export interface Settings {
  turnTimer: { enabled: boolean; turnSeconds: number; ropeSeconds: number };
  animations: { speed: 'normal' | 'fast'; reducedMotion: 'system' | 'on' | 'off' };
  sound: { enabled: boolean; volume: number };
  version: number;
}

export type SettingsPatch = {
  [Key in keyof Settings]?: Settings[Key] extends object ? Partial<Settings[Key]> : Settings[Key];
};

export const DEFAULT_SETTINGS: Settings = Object.freeze({
  turnTimer: Object.freeze({ enabled: true, turnSeconds: 60, ropeSeconds: 15 }),
  animations: Object.freeze({ speed: 'normal', reducedMotion: 'system' }),
  sound: Object.freeze({ enabled: true, volume: 0.7 }),
  version: 1,
});

function field(raw: unknown, key: string): unknown {
  try {
    return raw !== null && typeof raw === 'object' && Object.hasOwn(raw, key)
      ? (raw as Record<string, unknown>)[key] : undefined;
  } catch {
    return undefined;
  }
}

function number(raw: unknown, fallback: number, min: number, max: number): number {
  return typeof raw === 'number' && Number.isFinite(raw)
    ? Math.max(min, Math.min(max, raw)) : fallback;
}

function boolean(raw: unknown, fallback: boolean): boolean {
  return typeof raw === 'boolean' ? raw : fallback;
}

/** On a schema bump, apply ordered fromVersion -> fromVersion + 1 steps here. */
export function migrateSettings(raw: unknown, _fromVersion: number): unknown {
  return raw;
}

export function parseSettings(raw: unknown): Settings {
  const version = field(raw, 'version');
  const source = migrateSettings(raw, typeof version === 'number' ? version : 0);
  const timer = field(source, 'turnTimer');
  const animations = field(source, 'animations');
  const sound = field(source, 'sound');
  const defaults = DEFAULT_SETTINGS;
  const turnSeconds = number(field(timer, 'turnSeconds'), defaults.turnTimer.turnSeconds, 30, 180);
  const speed = field(animations, 'speed');
  const reducedMotion = field(animations, 'reducedMotion');
  return {
    turnTimer: {
      enabled: boolean(field(timer, 'enabled'), defaults.turnTimer.enabled),
      turnSeconds,
      ropeSeconds: number(field(timer, 'ropeSeconds'), defaults.turnTimer.ropeSeconds,
        5, Math.min(30, turnSeconds - 5)),
    },
    animations: {
      speed: speed === 'fast' || speed === 'normal' ? speed : defaults.animations.speed,
      reducedMotion: reducedMotion === 'on' || reducedMotion === 'off' || reducedMotion === 'system'
        ? reducedMotion : defaults.animations.reducedMotion,
    },
    sound: {
      enabled: boolean(field(sound, 'enabled'), defaults.sound.enabled),
      volume: number(field(sound, 'volume'), defaults.sound.volume, 0, 1),
    },
    version: defaults.version,
  };
}

export function updateSettings(current: Settings, patch: SettingsPatch): Settings {
  return parseSettings({
    ...current,
    ...patch,
    turnTimer: { ...current.turnTimer, ...patch.turnTimer },
    animations: { ...current.animations, ...patch.animations },
    sound: { ...current.sound, ...patch.sound },
  });
}
