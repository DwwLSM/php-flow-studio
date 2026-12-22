import { create } from 'zustand';

const KEY = 'php-flow-studio:studio-ui';

function loadFontSize(): number {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return 13;
    const parsed = JSON.parse(raw) as { fontSize?: number };
    return parsed.fontSize === 15 ? 15 : 13;
  } catch {
    return 13;
  }
}

interface StudioUiState {
  fontSize: number;
  setFontSize: (n: number) => void;
  toggleFontSize: () => void;
}

export const useStudioUi = create<StudioUiState>()((set, get) => ({
  fontSize: loadFontSize(),
  setFontSize: (n) => {
    const next = n === 15 ? 15 : 13;
    set({ fontSize: next });
    try {
      localStorage.setItem(KEY, JSON.stringify({ fontSize: next }));
    } catch {
      // preference persistence is optional
    }
  },
  toggleFontSize: () => get().setFontSize(get().fontSize === 13 ? 15 : 13),
}));
