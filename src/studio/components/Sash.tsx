import { useRef } from 'react';

interface SashProps {
  dir: 'v' | 'h';
  onDrag: (delta: number) => void;
  ariaLabel: string;
}

export default function Sash({ dir, onDrag, ariaLabel }: SashProps) {
  const last = useRef(0);
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    last.current = dir === 'v' ? e.clientX : e.clientY;
    const move = (ev: PointerEvent) => {
      const pos = dir === 'v' ? ev.clientX : ev.clientY;
      const delta = pos - last.current;
      last.current = pos;
      if (delta !== 0) onDrag(delta);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return (
    <div
      className={'sash sash--' + dir}
      role="separator"
      aria-label={ariaLabel}
      aria-orientation={dir === 'v' ? 'vertical' : 'horizontal'}
      onPointerDown={onPointerDown}
    />
  );
}
