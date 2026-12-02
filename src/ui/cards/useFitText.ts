import { nextTick, onBeforeUnmount, onMounted, ref, watch, type WatchSource } from 'vue';

/** Fit actual rendered text, including long descriptions and late-loading fonts. */
export function useFitText(source: WatchSource<string>) {
  const element = ref<HTMLElement>();
  let observer: ResizeObserver | undefined;
  let active = true;
  function fit() {
    const node = element.value;
    if (!active || !node) return;
    const style = getComputedStyle(node);
    const max = parseFloat(style.getPropertyValue('--fit-font-max'));
    const min = parseFloat(style.getPropertyValue('--fit-font-min'));
    const step = parseFloat(style.getPropertyValue('--fit-font-step'));
    if (![max, min, step].every(Number.isFinite) || step <= 0) return;
    let size = max;
    node.style.setProperty('--fitted-font', `${size}px`);
    while (size > min && (node.scrollHeight > node.clientHeight || node.scrollWidth > node.clientWidth)) {
      size = Math.max(min, size - step);
      node.style.setProperty('--fitted-font', `${size}px`);
    }
  }
  watch(source, () => { void nextTick(fit); });
  onMounted(() => {
    fit();
    observer = new ResizeObserver(fit);
    if (element.value) observer.observe(element.value);
    void document.fonts.ready.then(fit);
  });
  onBeforeUnmount(() => { active = false; observer?.disconnect(); });
  return element;
}
