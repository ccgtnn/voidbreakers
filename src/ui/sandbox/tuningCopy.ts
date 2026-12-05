import { nextTick, onBeforeUnmount, ref } from 'vue';
export function tuningClipboard(): Pick<Clipboard, 'writeText'> | undefined {
  try { return navigator.clipboard; } catch { return undefined; }
}
/** Shared clipboard lifecycle for the two priest panels. */
export function useTuningCopy(encode: () => Promise<{ text: string; copied: boolean }>) {
  const fallback = ref(''), message = ref(''), text = ref<HTMLTextAreaElement>();
  let generation = 0;
  function invalidate() { generation++; fallback.value = ''; message.value = ''; }
  async function copy() {
    const version = ++generation;
    const result = await encode();
    if (version !== generation) return;
    fallback.value = result.copied ? '' : result.text;
    message.value = result.copied ? 'Настройки скопированы' : 'Выделите и скопируйте JSON';
    await nextTick();
    if (version === generation) text.value?.select();
  }
  onBeforeUnmount(invalidate);
  return { fallback, message, text, copy, invalidate };
}
