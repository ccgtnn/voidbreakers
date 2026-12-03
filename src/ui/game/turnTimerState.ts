import { shallowRef } from 'vue';

// Shared input gate; timeout actions pass through a separate store entry point.
export const turnExpired = shallowRef(false);
