/** Fractions of the existing wave step, shared by playback, WAAPI and number CSS. */
export const WAVE_PHASES = { prepared: .18, contact: .6 } as const;
export function wavePhases(duration: number) {
  const contact = duration * WAVE_PHASES.contact;
  return { contact, aftermath: duration - contact };
}
