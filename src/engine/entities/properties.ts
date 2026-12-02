import type { Keyword } from '../../effects/index';

/** Mutable character properties may come from a card keyword or an effect status. */
export function hasProperty(entity: { keywords?: readonly Keyword[]; statuses?: readonly { status: string }[] }, name: string): boolean {
  return !!entity.keywords?.some((keyword) => (typeof keyword === 'string' ? keyword : keyword.type) === name)
    || !!entity.statuses?.some((entry) => entry.status === name);
}
