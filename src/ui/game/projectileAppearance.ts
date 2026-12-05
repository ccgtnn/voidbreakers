import type { ComputedRef, InjectionKey } from 'vue';

export type ProjectileAppearance = 'default' | 'priest-preview' | 'priest-wave-preview';
// Only the sandbox provides this optional presentation parameter.
export const projectileAppearanceKey: InjectionKey<ComputedRef<ProjectileAppearance>> = Symbol('projectileAppearance');
