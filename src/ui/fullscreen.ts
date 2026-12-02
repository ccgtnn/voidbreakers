export async function enterPhoneFullscreen(): Promise<boolean> {
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone;
  if (document.fullscreenElement || standalone ||
      window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) return true;

  try {
    await document.documentElement.requestFullscreen();
  } catch { return false; }
  try {
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (orientation: 'landscape') => Promise<void>;
    };
    await orientation.lock?.('landscape');
  } catch { /* Orientation locking is optional on this browser. */ }
  return true;
}

// Only pointerup calls this gate; one request per gesture, with retries after denial.
export function createFullscreenTouch() {
  let attempted = false;
  return async (pointerType: string, eligible: boolean) => {
    if (pointerType !== 'touch' || !eligible || attempted) return;
    attempted = true;
    attempted = await enterPhoneFullscreen();
  };
}
