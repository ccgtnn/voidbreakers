export type TimerPhase = 'hidden' | 'rope' | 'expired';
export type TimerReading = { remaining: number; phase: TimerPhase; fraction: number };

/** All times are milliseconds. The caller supplies a monotonic clock. */
export function createTurnTimer(turnSeconds: number, ropeSeconds: number) {
  let startedAt: number | undefined;
  let pausedAt: number | undefined;
  function remaining(now: number): number {
    return startedAt === undefined ? turnSeconds * 1000
      : Math.max(0, turnSeconds * 1000 - Math.max(0, (pausedAt ?? now) - startedAt));
  }
  function read(now: number): TimerReading {
    const left = remaining(now);
    return {
      remaining: left,
      phase: startedAt === undefined || left > ropeSeconds * 1000 ? 'hidden' : left > 0 ? 'rope' : 'expired',
      fraction: Math.max(0, Math.min(1, left / (ropeSeconds * 1000))),
    };
  }
  return { start: (now: number) => { startedAt = now; pausedAt = undefined; }, remaining, read,
    pause: (now: number) => { if (startedAt !== undefined && pausedAt === undefined) pausedAt = now; },
    resume: (now: number) => {
      if (startedAt !== undefined && pausedAt !== undefined) startedAt += now - pausedAt;
      pausedAt = undefined;
    },
    reset: () => { startedAt = undefined; pausedAt = undefined; } };
}
