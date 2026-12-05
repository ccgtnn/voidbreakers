import '../../styles/vars.css';
import '../../styles/battle.css';
import '../../styles/minion-token.css';
import '../../styles/stat-badge.css';
import './study.css';
import { calculateSceneScale, selectBattleLayout } from '../../layout';
import { createDischargePlayer } from './player';
import { registerServiceWorker } from '../../serviceWorker';
import type { Point } from '../../game/discharge/model';
const viewport = document.querySelector<HTMLElement>('.battle-viewport')!;
const scene = document.querySelector<HTMLElement>('.battle-scene')!;
const canvas = document.querySelector<HTMLCanvasElement>('canvas')!;
const container = document.querySelector<HTMLElement>('#targets')!;
const count = document.querySelector<HTMLSelectElement>('#count')!;
const speed = document.querySelector<HTMLSelectElement>('#speed')!;
let targets: Point[] = [], origin: Point = { x: 0, y: 0 };
const player = createDischargePlayer(canvas, () => ({ origin, targets,
  reduced: matchMedia('(prefers-reduced-motion: reduce)').matches }));
function replay() {
  player.replay(scene.clientWidth, scene.clientHeight, Number(speed.value), devicePixelRatio || 1);
}
function layout() {
  player.stop();
  viewport.dataset.layout = selectBattleLayout(innerWidth, innerHeight, matchMedia('(pointer: coarse)').matches);
  const style = getComputedStyle(scene), px = (key: string) => parseFloat(style.getPropertyValue(key));
  scene.style.setProperty('--scene-scale', String(calculateSceneScale(innerWidth, innerHeight, px('--scene-width'), px('--scene-height'))));
  const center = px('--hero-x'), top = px('--enemy-board-y'), bottom = px('--player-board-y');
  origin = { x: center, y: px('--table-y') + px('--seam-y') };
  const total = Number(count.value), columns = Math.min(7, total), gap = px('--token-width') + px('--token-gap');
  targets = Array.from({ length: total }, (_, i) => ({ x: center + (i % columns - (columns - 1) / 2) * gap, y: i < 7 ? top : bottom }));
  container.replaceChildren(...targets.map((at, i) => {
    const target = document.createElement('div'); target.className = 'study-target';
    target.style.left = `${at.x}px`; target.style.top = `${at.y}px`;
    target.setAttribute('aria-label', `Условная цель ${i + 1}, атака 3, здоровье 6`);
    const frame = document.createElement('div'); frame.className = 'token-frame';
    const image = document.createElement('img'); image.src = `${import.meta.env.BASE_URL}art/cards/neutral/18.webp`; image.alt = '';
    frame.append(image); target.append(frame);
    for (const [kind, value] of [['attack', '3'], ['health', '6']]) {
      const badge = document.createElement('span'); badge.className = `stat-badge stat-base badge-${kind}`;
      const label = document.createElement('span'); label.textContent = value!; badge.append(label); target.append(badge);
    }
    return target;
  }));
  replay();
}
document.querySelector('#replay')!.addEventListener('click', replay);
count.addEventListener('change', layout); speed.addEventListener('change', replay);
window.addEventListener('resize', layout);
window.addEventListener('pagehide', player.stop);
window.addEventListener('pageshow', event => { if (event.persisted) layout(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) player.stop(); else replay(); });
layout();
registerServiceWorker();
