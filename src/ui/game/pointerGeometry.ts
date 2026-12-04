import { presentationPosition } from './presentation';
import { shownViewer } from './store';
import type { EntityRef } from '../../effects/index';
import { insertionPosition, scenePoint, type DropZone } from './drag';
import type { Click } from './interaction';

export const controlElement = (target: EventTarget | null) =>
  target instanceof Element ? target.closest<HTMLElement>('[data-input], [data-preview-id]') : null;
export function controlInput(element: HTMLElement | null): Click | undefined {
  return element?.dataset.input ? JSON.parse(element.dataset.input) as Click : undefined;
}
export function geometry(scene: HTMLElement) {
  const rect = scene.getBoundingClientRect(), scale = rect.width / scene.clientWidth;
  const point = (x: number, y: number) => scenePoint(x, y, rect.left, rect.top, scale);
  const center = (element: Element) => {
    const box = element.getBoundingClientRect();
    return point(box.left + box.width / 2, box.top + box.height / 2);
  };
  const row = scene.querySelector('.board-player')!;
  const tokens = Array.from(row.querySelectorAll('.board-character:not(.dying) .character-button'));
  const ids = tokens.map(token => Number(token.closest<HTMLElement>('[data-token]')?.dataset.token));
  const gap = (index: number) => presentationPosition(shownViewer.value, ids, index);
  const centers = tokens.map(token => center(token).x);
  const hand = scene.querySelector('.hand-row.side-player');
  const handY = hand ? point(0, hand.getBoundingClientRect().top).y : scene.clientHeight;
  const styles = getComputedStyle(scene);
  const seamY = parseFloat(styles.getPropertyValue('--table-y')) + parseFloat(styles.getPropertyValue('--seam-y'));
  const rowY = parseFloat(styles.getPropertyValue('--player-board-y'));
  const spacing = tokens.length > 1 ? centers[1]! - centers[0]!
    : parseFloat(styles.getPropertyValue('--token-width')) + parseFloat(styles.getPropertyValue('--token-gap'));
  const visualPoint = (position: number) => ({
    x: centers.length ? position === 0 ? centers[0]! - spacing / 2
      : position === centers.length ? centers.at(-1)! + spacing / 2
        : (centers[position - 1]! + centers[position]!) / 2 : parseFloat(styles.getPropertyValue('--hero-x')),
    y: rowY,
  });
  const positionPoint = (position: number) => {
    const index = Array.from({ length: centers.length + 1 }, (_, i) => i).find(i => gap(i) === position);
    return visualPoint(index ?? centers.length);
  };
  function zone(x: number, y: number): DropZone {
    const p = point(x, y);
    if (p.x < 0 || p.x > scene.clientWidth || p.y < 0 || p.y > scene.clientHeight) return { kind: 'outside' };
    if (p.y >= handY) return { kind: 'hand' };
    const input = controlInput(controlElement(document.elementFromPoint(x, y)));
    const target: EntityRef | undefined = input?.kind === 'character' ? input.ref : undefined;
    return p.y >= seamY ? { kind: 'board', position: gap(insertionPosition(p.x, centers)), target }
      : { kind: 'above', target };
  }
  return { point, center, zone, positionPoint, handY };
}
