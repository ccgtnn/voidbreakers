/** Hold-to-inspect lifetime. Movement hands control to drag; release always closes. */
export function createCardHold(open: () => void, close: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  function move() { clearTimeout(timer); timer = undefined; }
  function end() { move(); close(); }
  function start(pointerType: string) {
    move();
    if (pointerType !== 'mouse') timer = setTimeout(open, 450);
  }
  return { start, move, end };
}
