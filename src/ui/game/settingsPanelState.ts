import { shallowReadonly, shallowRef } from 'vue';

const open = shallowRef(false);
export const settingsOpen = shallowReadonly(open);
export function setSettingsOpen(value: boolean) { open.value = value; }
