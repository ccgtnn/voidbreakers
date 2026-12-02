// Gesture state is independent of DOM; pinned previews survive pointer release.
export function createHandPress(open: () => void, close: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let longPressed = false;
  let pinned = false;
  let suppressClick = false;
  function cancelTimer() { clearTimeout(timer); timer = undefined; }
  function start() {
    cancelTimer();
    longPressed = false;
    suppressClick = false;
    timer = setTimeout(() => { longPressed = true; pinned = true; open(); }, 450);
  }
  function end() {
    cancelTimer();
    suppressClick = longPressed || pinned;
    longPressed = false;
  }
  function dismiss() { cancelTimer(); pinned = false; suppressClick = false; close(); }
  function choose() {
    cancelTimer();
    if (suppressClick || pinned) { suppressClick = false; return false; }
    return true;
  }
  return { start, end, choose, dismiss, cancelTimer,
    isPinned: () => pinned, isLongPressed: () => longPressed };
}
