import { useContext, useEffect, useRef, useState } from 'react';
import { EdgeLabelRenderer, getBezierPath, type EdgeProps, type EdgeTypes } from '@xyflow/react';
import type { EdgeVisual } from '../engine/types';
import { pick } from '../i18n';
import { PacketContext } from './packetContext';

interface DotState {
  x: number;
  y: number;
  opacity: number;
}

interface DotProps {
  pathRef: React.RefObject<SVGPathElement | null>;
  path: string;
  tone: string;
  direction: string;
  durationMs: number;
}

function PacketDot({ pathRef, path, tone, direction, durationMs }: DotProps) {
  const [pt, setPt] = useState<DotState | null>(null);

  useEffect(() => {
    let raf = 0;
    let cancelled = false;
    const start = performance.now();
    const tick = (now: number) => {
      if (cancelled) return;
      const el = pathRef.current;
      if (!el) {
        setPt(null);
        return;
      }
      const t = Math.min(1, (now - start) / Math.max(120, durationMs));
      let len = 0;
      try {
        len = el.getTotalLength();
      } catch {
        len = 0;
      }
      if (len <= 0) {
        raf = requestAnimationFrame(tick);
        return;
      }
      const frac = direction === 'back' ? 1 - t : t;
      try {
        const p = el.getPointAtLength(len * frac);
        setPt({ x: p.x, y: p.y, opacity: t < 0.86 ? 1 : Math.max(0, 1 - (t - 0.86) / 0.14) });
      } catch {
        setPt(null);
      }
      if (t < 1) raf = requestAnimationFrame(tick);
      else setPt(null);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [path, durationMs, direction, pathRef]);

  if (!pt) return null;
  return (
    <g transform={'translate(' + pt.x + ' ' + pt.y + ')'} opacity={pt.opacity} className={'packet tone-' + tone}>
      <circle className="packet-halo" r={14} />
      <circle className="packet-core" r={4.4} />
    </g>
  );
}

export function FlowEdge(props: EdgeProps) {
  const edgeData = props.data as unknown as EdgeVisual | undefined;
  const pathRef = useRef<SVGPathElement | null>(null);
  const ctx = useContext(PacketContext);
  const packets = ctx.byEdge[props.id] || [];

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX: props.sourceX,
    sourceY: props.sourceY,
    sourcePosition: props.sourcePosition,
    targetX: props.targetX,
    targetY: props.targetY,
    targetPosition: props.targetPosition,
    curvature: 0.32,
  });

  const tone = edgeData?.tone || 'slate';
  const status = edgeData?.status || 'idle';
  const dashed = edgeData?.dashed ? ' is-dashed' : '';
  const activePacket = packets.length > 0 ? packets[packets.length - 1] : null;
  const packetLabel = activePacket && activePacket.label ? pick(activePacket.label, ctx.lang) : '';
  const label = packetLabel || edgeData?.label || '';
  const labelTone = activePacket && activePacket.tone ? activePacket.tone : tone;

  return (
    <>
      <path ref={pathRef} d={edgePath} className={'edge-glow tone-' + tone + ' status-' + status} />
      <path d={edgePath} className={'edge-line tone-' + tone + ' status-' + status + dashed} />
      {packets.map((p, i) => (
        <PacketDot
          key={ctx.nonce + ':' + i}
          pathRef={pathRef}
          path={edgePath}
          tone={p.tone || tone}
          direction={p.direction || 'forward'}
          durationMs={ctx.durationMs}
        />
      ))}
      {label ? (
        <EdgeLabelRenderer>
          <div
            className={'edge-label tone-' + labelTone + ' status-' + status + (activePacket ? ' is-packet' : '')}
            style={{ transform: 'translate(-50%, -50%) translate(' + labelX + 'px,' + labelY + 'px)' }}
          >
            {label}
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}

export const edgeTypes: EdgeTypes = { flow: FlowEdge };
