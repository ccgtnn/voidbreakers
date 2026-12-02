export async function enterPhoneFullscreen(): Promise<void> {
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone;
  if (document.fullscreenElement || standalone ||
      window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) return;

  try {
    await document.documentElement.requestFullscreen();
  } catch { /* Fullscreen may be unavailable or denied. */ }
  try {
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (orientation: 'landscape') => Promise<void>;
    };
    await orientation.lock?.('landscape');
  } catch { /* Orientation locking is optional on this browser. */ }
}
