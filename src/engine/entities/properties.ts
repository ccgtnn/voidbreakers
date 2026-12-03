import type { AuraKeyword } from './types';
import type { Keyword, KeywordName } from '../../effects/index';

/** Intrinsic, granted and unconsumed aura keywords share the same property rules. */
type Properties = {
  keywords?: readonly Keyword[];
  statuses?: readonly { status: string }[];
  grantedKeywords?: readonly { keyword: KeywordName }[];
  auraKeywords?: readonly AuraKeyword[];
};
export function hasProperty(entity: Properties, name: string): boolean {
  return !!entity.grantedKeywords?.some(entry => entry.keyword === name)
    || !!entity.auraKeywords?.some(entry => !entry.consumed && entry.keyword === name)
    || !!entity.keywords?.some((keyword) => (typeof keyword === 'string' ? keyword : keyword.type) === name)
    || !!entity.statuses?.some((entry) => entry.status === name);
}
