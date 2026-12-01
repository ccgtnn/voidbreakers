import type { MatchState } from '../state';
import type { CardCatalog } from '../entities/types';
import type { MatchEvent } from '../events';

export interface KernelContext { state: MatchState; catalog: CardCatalog; events: MatchEvent[]; deferWinner?: boolean }
export const quantity = (value: number): number => Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
