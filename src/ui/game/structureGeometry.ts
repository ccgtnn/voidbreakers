/** Logical scene coordinates; sizes/positions are set once, only transform/opacity animate. */
export function structureGeometry(scene: HTMLElement) {
  const rect = scene.getBoundingClientRect(), scale = rect.width / scene.clientWidth;
  const styles = getComputedStyle(scene);
  const number = (name: string) => parseFloat(styles.getPropertyValue(name));
  const find = (selector: string) => scene.querySelector<HTMLElement>(selector);
  const box = (element: Element) => {
    const r = element.getBoundingClientRect();
    return { x: (r.left + r.width / 2 - rect.left) / scale, y: (r.top + r.height / 2 - rect.top) / scale,
      width: r.width / scale, height: r.height / scale };
  };
  const place = (element: HTMLElement, x: number, y: number, width: number, height: number) => {
    Object.assign(element.style, { left: `${x - width / 2}px`, top: `${y - height / 2}px`, width: `${width}px`, height: `${height}px` });
  };
  const length = (name: string) => {
    const probe = document.createElement('div');
    Object.assign(probe.style, { position: 'absolute', visibility: 'hidden', width: `var(${name})` });
    scene.append(probe);
    const value = parseFloat(getComputedStyle(probe).width);
    probe.remove();
    return value;
  };
  const animations: Animation[] = [];
  const play = (element: HTMLElement, frames: Keyframe[], duration: number, delay = 0) => {
    animations.push(element.animate(frames, { duration, delay, easing: 'ease-in-out', fill: 'both' }));
  };
  return { scene, number, find, box, place, length, play, stop: () => animations.forEach(a => a.cancel()) };
}
export type StructureGeometry = ReturnType<typeof structureGeometry>;
