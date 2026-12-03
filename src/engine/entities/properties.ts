import type { AuraKeyword, AuraStatus } from './types';
import type { Keyword, KeywordName } from '../../effects/index';

/** Intrinsic, granted and unconsumed aura keywords share the same property rules. */
type Properties = {
  keywords?: readonly Keyword[];
  statuses?: readonly { status: string }[];
  grantedKeywords?: readonly { keyword: KeywordName }[];
  auraKeywords?: readonly AuraKeyword[];
  auraStatuses?: readonly AuraStatus[];
};
export function hasProperty(entity: Properties, name: string): boolean {
  return !!entity.auraStatuses?.some(entry => entry.status === name)
    || !!entity.grantedKeywords?.some(entry => entry.keyword === name)
    || !!entity.auraKeywords?.some(entry => !entry.consumed && entry.keyword === name)
    || !!entity.keywords?.some((keyword) => (typeof keyword === 'string' ? keyword : keyword.type) === name)
    || !!entity.statuses?.some((entry) => entry.status === name);
}

/** Active properties: boolean names count once; spellDamage amounts add across all sources. */
export function activeKeywords(entity: Properties): Map<string, number> {
  const result = new Map<string, number>();
  const add = (name: string, amount = 1) => result.set(name,
    name === 'spellDamage' ? (result.get(name) ?? 0) + amount : 1);
  for (const keyword of entity.keywords ?? []) {
    if (typeof keyword === 'string') add(keyword);
    else add(keyword.type, keyword.amount);
  }
  for (const entry of entity.statuses ?? []) add(entry.status);
  for (const entry of entity.auraStatuses ?? []) add(entry.status);
  for (const entry of entity.grantedKeywords ?? []) add(entry.keyword);
  for (const entry of entity.auraKeywords ?? []) if (!entry.consumed) add(entry.keyword);
  return result;
}
