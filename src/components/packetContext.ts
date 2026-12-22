import { createContext } from 'react';
import type { PacketAction } from '../engine/types';

export interface PacketContextValue {
  nonce: number;
  byEdge: Record<string, PacketAction[]>;
  durationMs: number;
}

export const PacketContext = createContext<PacketContextValue>({ nonce: 0, byEdge: {}, durationMs: 600 });
