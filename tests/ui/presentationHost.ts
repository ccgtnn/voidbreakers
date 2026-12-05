import { markRaw, createRenderer } from 'vue';
import { vi } from 'vitest';
import { timedAnimation } from './waapiFixture';

export const visualAnimations: {
  node: VisualNode; frames: Keyframe[]; options: KeyframeAnimationOptions;
  animation: ReturnType<typeof timedAnimation>;
}[] = [];
let serial = 0;
/** The existing renderer/WAAPI adapters with attached nodes and controlled logical geometry. */
export class VisualNode {
  readonly id = ++serial;
  props: Record<string, unknown> = {};
  children: VisualNode[] = [];
  parentElement: VisualNode | undefined;
  text = '';
  style: Record<string, unknown> & { setProperty: (key: string, value: string) => void } = {
    setProperty: (key, value) => { this.style[key] = value; },
  };
  clientWidth = 1600;
  clientHeight = 900;
  offsetWidth = 100;
  offsetHeight = 140;
  constructor(readonly tag = 'div') { markRaw(this); }
  get dataset(): Record<string, string> {
    return Object.fromEntries(Object.entries(this.props).filter(([key, value]) => key.startsWith('data-') && value !== undefined)
      .map(([key, value]) => [key.slice(5), String(value)]));
  }
  listeners = new Map<string, EventListener>();
  addEventListener(name: string, listener: EventListener) { this.listeners.set(name, listener); }
  removeEventListener(name: string) { this.listeners.delete(name); }
  setAttribute(name: string, value: string) { this.props[name] = value; }
  removeAttribute(name: string) { delete this.props[name]; }
  hasPointerCapture() { return false; }
  setPointerCapture() {}
  releasePointerCapture() {}
  get classList() { return { contains: (value: string) => this.matches(`.${value}`) }; }
  matches(selector: string): boolean {
    const tagClass = selector.match(/^([\w-]+)(\.[\w-]+)$/);
    if (tagClass) return this.tag === tagClass[1] && this.matches(tagClass[2]!);
    if (selector.includes(',')) return selector.split(',').some(s => this.matches(s.trim()));
    if (!selector.startsWith('[') && selector.includes(' ')) {
      const parts = selector.split(' '), last = parts.pop()!;
      return this.matches(last) && !!this.parentElement?.closest(parts.join(' '));
    }
    if (selector.includes(':not(')) selector = selector.replace(/:not\([^)]+\)/g, '');
    if (/^\.[\w-]+\./.test(selector)) return selector.split('.').filter(Boolean).every(c => this.matches(`.${c}`));
    if (selector.startsWith('.')) return String(this.props.class ?? '').split(' ').includes(selector.slice(1));
    const attr = selector.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
    return attr ? this.props[attr[1]!] !== undefined
      && (attr[2] === undefined || String(this.props[attr[1]!]) === attr[2]) : this.tag === selector;
  }
  querySelectorAll(selector: string): VisualNode[] {
    return this.children.flatMap(c => [
      ...(selector.split(',').some(s => c.matches(s.trim())) ? [c] : []), ...c.querySelectorAll(selector),
    ]);
  }
  querySelector(selector: string) { return this.querySelectorAll(selector)[0] ?? null; }
  closest(selector: string): VisualNode | null {
    return this.matches(selector) ? this : this.parentElement?.closest(selector) ?? null;
  }
  append(child: VisualNode) { child.remove(); this.children.push(child); child.parentElement = this; }
  remove() {
    const row = this.parentElement?.children;
    if (row) row.splice(row.indexOf(this), 1);
    this.parentElement = undefined;
  }
  getBoundingClientRect() {
    if (this.matches('.battle-scene')) return { left: 0, top: 0, width: 1600, height: 900 };
    const row = this.closest('.board-row');
    const index = row?.querySelectorAll('[data-token]').findIndex(n => n === this.closest('[data-token]')) ?? 0;
    return { left: 300 + Math.max(0, index) * 160, top: 400, width: 100, height: 140 };
  }
  animate(frames: Keyframe[], options: KeyframeAnimationOptions) {
    const animation = timedAnimation(Number(options.duration), Number(options.delay ?? 0));
    visualAnimations.push({ node: this, frames, options, animation });
    return animation;
  }
  visible(): boolean {
    if (this.style.visibility === 'hidden' || this.style.opacity === 0) return false;
    const running = visualAnimations.filter(a => a.node === this && a.animation.playState !== 'idle').at(-1);
    return (!running || opacity(running) > 0) && (!this.parentElement || this.parentElement.visible());
  }
}
export function opacity(record: typeof visualAnimations[number]) {
  const time = Number(record.animation.currentTime) - Number(record.options.delay ?? 0);
  const ratio = Math.max(0, Math.min(1, time / Number(record.options.duration)));
  const frames = record.frames.map((f, i, all) => ({ ...f, opacity: f.opacity, offset: f.offset ?? i / (all.length - 1) }));
  const index = frames.findIndex(f => Number(f.offset) >= ratio);
  if (index <= 0) return Number(frames[0]?.opacity ?? 1);
  const from = frames[index - 1]!, to = frames[index]!;
  return Number(from.opacity ?? 1) + (Number(to.opacity ?? 1) - Number(from.opacity ?? 1))
    * (ratio - Number(from.offset)) / (Number(to.offset) - Number(from.offset));
}
export const visualRenderer = createRenderer<VisualNode, VisualNode>({
  createElement: tag => new VisualNode(tag),
  createText: text => { const n = new VisualNode('#text'); n.text = text; return n; },
  createComment: () => new VisualNode('#comment'),
  insert(child, parent, anchor) {
    child.remove(); child.parentElement = parent;
    const index = anchor ? parent.children.indexOf(anchor) : -1;
    if (index < 0) parent.children.push(child); else parent.children.splice(index, 0, child);
  },
  remove: n => n.remove(), setText: (n, value) => { n.text = value; },
  setElementText: (n, value) => { n.text = value; n.children = []; },
  patchProp(n, key, _, value) {
    n.props[key] = value;
    if (key === 'style') n.style = { setProperty: n.style.setProperty, ...value };
  },
  parentNode: n => n.parentElement ?? null,
  nextSibling(n) { const row = n.parentElement?.children ?? []; return row[row.indexOf(n) + 1] ?? null; },
});
export function stubVisualEnvironment(reduced = false) {
  vi.stubGlobal('window', { innerWidth: 1600, innerHeight: 900, matchMedia: () => ({ matches: reduced }),
    addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => '100', width: '100', height: '140', transform: 'none' }));
  vi.stubGlobal('document', { createElement: () => new VisualNode() });
}
