import { createContext } from 'react';
import type { Language, PacketAction } from '../engine/types';

export interface PacketContextValue {
  nonce: number;
  byEdge: Record<string, PacketAction[]>;
  durationMs: number;
  lang: Language;
}

export const PacketContext = createContext<PacketContextValue>({ nonce: 0, byEdge: {}, durationMs: 600, lang: 'en' });
