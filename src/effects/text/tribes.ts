import type { Tribe } from '../types/entities';

export const tribeLabel = (tribe: Tribe): 'Зверь' | 'Механизм' =>
  tribe === 'beast' ? 'Зверь' : 'Механизм';
