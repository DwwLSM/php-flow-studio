import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  ReactFlow,
  ReactFlowProvider,
  useNodesState,
  useReactFlow,
  type Edge,
  type Node,
  type OnNodesChange,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useAppStore } from '../state/store';
import { graphAt } from '../engine/graph';
import { defaultPosition } from '../engine/layout';
import type { NodeId, PacketAction, ToastAction } from '../engine/types';
import { nodeTypes } from './nodes/ActorNodes';
import { edgeTypes } from './FlowEdge';
import { PacketContext } from './packetContext';
import { IconFit, IconMinus, IconPlus } from './Icons';

const PRO_OPTIONS = { hideAttribution: true };

function StageToast({ tone, title, detail, nonce }: { tone: string; title: string; detail?: string; nonce: number }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    setVisible(true);
    const timer = window.setTimeout(() => setVisible(false), 2800);
    return () => window.clearTimeout(timer);
  }, [nonce]);
  if (!visible) return null;
  return (
    <div className={'stage-toast toast--' + tone} role="status">
      <span className="toast-dot" />
      <span className="toast-copy">
        <strong>{title}</strong>
        {detail ? <span>{detail}</span> : null}
      </span>
    </div>
  );
}

interface DesiredNode {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: Record<string, unknown>;
  draggable: boolean;
  selectable: boolean;
  selected: boolean;
}

function FlowCanvasInner() {
  const cursor = useAppStore((s) => s.cursor);
  const liveMode = useAppStore((s) => s.liveMode);
  const speed = useAppStore((s) => s.speed);
  const playing = useAppStore((s) => s.playing);
  const steps = useAppStore((s) => s.result.trace.steps);
  const baseGraph = useAppStore((s) => s.baseGraph);
  const previewGraph = useAppStore((s) => s.previewGraph);
  const positions = useAppStore((s) => s.positions);
  const fitRequest = useAppStore((s) => s.fitRequest);
  const selectedNode = useAppStore((s) => s.selectedNode);
  const hoveredLine = useAppStore((s) => s.hoveredLine);
  const lineToNodes = useAppStore((s) => s.lineToNodes);
  const moveNode = useAppStore((s) => s.moveNode);
  const selectNode = useAppStore((s) => s.selectNode);

  const { fitView, zoomIn, zoomOut } = useReactFlow();
  const [rfNodes, setRfNodes, onRfNodesChange] = useNodesState<Node>([]);

  const step = cursor >= 0 ? steps[cursor] : null;

  const graph = useMemo(() => {
    if (cursor >= 0) return graphAt(baseGraph, steps, cursor);
    return liveMode ? previewGraph : baseGraph;
  }, [cursor, baseGraph, previewGraph, liveMode, steps]);

  const activeIds = useMemo(() => new Set<string>(step ? step.nodes : []), [step]);
  const spotIds = useMemo(() => new Set<string>(hoveredLine != null ? lineToNodes[hoveredLine] || [] : []), [hoveredLine, lineToNodes]);

  const desired = useMemo<DesiredNode[]>(
    () =>
      graph.order
        .map((id): DesiredNode | null => {
          const data = graph.nodes[id];
          if (!data) return null;
          return {
            id,
            type: id,
            position: positions[id] || defaultPosition(id),
            data: { ...data, __active: activeIds.has(id), __spot: spotIds.has(id), __run: cursor >= 0, __line: cursor >= 0 && step ? step.line : null } as unknown as Record<string, unknown>,
            draggable: true,
            selectable: true,
            selected: selectedNode === id,
          };
        })
        .filter((n): n is DesiredNode => n !== null),
    [graph, positions, activeIds, spotIds, selectedNode, cursor, step],
  );

  useEffect(() => {
    setRfNodes((prev) => {
      const prevMap = new Map(prev.map((n) => [n.id, n]));
      return desired.map((d) => {
        const old = prevMap.get(d.id);
        return old ? ({ ...old, ...d } as Node) : (d as unknown as Node);
      });
    });
  }, [desired, setRfNodes]);

  const edges = useMemo<Edge[]>(
    () =>
      Object.values(graph.edges).map((e) => ({
        id: e.id,
        source: e.from,
        target: e.to,
        sourceHandle: e.sourceHandle,
        targetHandle: e.targetHandle,
        type: 'flow',
        data: e as unknown as Record<string, unknown>,
        selectable: false,
        focusable: false,
      })),
    [graph.edges],
  );

  const packetValue = useMemo(() => {
    const byEdge: Record<string, PacketAction[]> = {};
    if (step) {
      for (const a of step.actions) {
        if (a.type === 'packet') {
          if (!byEdge[a.edge]) byEdge[a.edge] = [];
          byEdge[a.edge].push(a);
        }
      }
    }
    return { nonce: cursor, byEdge, durationMs: Math.max(140, 650 / speed) };
  }, [cursor, step, speed]);

  const toast = step ? (step.actions.find((a) => a.type === 'toast') as ToastAction | undefined) : undefined;

  const handleNodesChange: OnNodesChange = useCallback(
    (changes) => {
      onRfNodesChange(changes);
      for (const ch of changes.getByType('position')) {
        if (ch.position) moveNode(ch.id as NodeId, ch.position);
      }
    },
    [moveNode, onRfNodesChange],
  );

  const handleNodeClick = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      selectNode(node.id as NodeId);
    },
    [selectNode],
  );

  const handlePaneClick = useCallback(() => {
    selectNode(null);
  }, [selectNode]);

  const actorKey = graph.order.join(',') + '|' + Object.keys(graph.edges).length;
  const prevActorKey = useRef<string | null>(null);

  useEffect(() => {
    // Refit the stage whenever the preview actor set changes (first paint, preset switch, typing)
    if (cursor >= 0) return;
    if (prevActorKey.current === actorKey) return;
    prevActorKey.current = actorKey;
    const t1 = window.setTimeout(() => {
      void fitView({ padding: 22 });
    }, 140);
    const t2 = window.setTimeout(() => {
      void fitView({ padding: 22 });
    }, 560);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [actorKey, cursor, fitView]);

  useEffect(() => {
    if (fitRequest === 0) return;
    const t1 = window.setTimeout(() => {
      void fitView({ padding: 22, duration: 420 });
    }, 90);
    const t2 = window.setTimeout(() => {
      void fitView({ padding: 22 });
    }, 620);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [fitRequest, fitView]);

  const last = steps.length - 1;
  const lastStep = steps.length > 0 ? steps[steps.length - 1] : null;
  let stateText = 'idle';
  if (cursor >= 0) {
    if (playing) stateText = 'playing · step ' + (cursor + 1) + ' / ' + steps.length;
    else if (cursor >= last) {
      stateText =
        lastStep && (lastStep.kind === 'die' || lastStep.kind === 'error')
          ? 'halted · ' + steps.length + ' steps'
          : 'complete · ' + steps.length + ' steps';
    } else stateText = 'paused · step ' + (cursor + 1) + ' / ' + steps.length;
  } else {
    stateText = liveMode ? 'preview · ' + previewGraph.order.length + ' actors ready' : 'live preview off';
  }

  return (
    <div className="stage-pane">
      <div className="stage-bar">
        <div className="stage-status">
          <span className={'stage-pulse' + (cursor >= 0 ? ' is-live' : '')} />
          <span className="stage-name">Visual stage</span>
          <span className="stage-state">{stateText}</span>
        </div>
        <div className="stage-zoom">
          <button type="button" className="icon-btn" aria-label="Zoom out" onClick={() => void zoomOut({ duration: 160 })}>
            <IconMinus size={15} />
          </button>
          <button type="button" className="icon-btn" aria-label="Fit view" onClick={() => void fitView({ padding: 22, duration: 280 })}>
            <IconFit size={15} />
          </button>
          <button type="button" className="icon-btn" aria-label="Zoom in" onClick={() => void zoomIn({ duration: 160 })}>
            <IconPlus size={15} />
          </button>
        </div>
      </div>
      <div className="stage-canvas">
        <PacketContext.Provider value={packetValue}>
          <ReactFlow
            nodes={rfNodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={handleNodesChange}
            onNodeClick={handleNodeClick}
            onPaneClick={handlePaneClick}
            nodesConnectable={false}
            elementsSelectable
            zoomOnDoubleClick={false}
            minZoom={0.32}
            maxZoom={1.9}
            proOptions={PRO_OPTIONS}
            deleteKeyCode={null}
            multiSelectionKeyCode={null}
          >
            <Background variant={BackgroundVariant.Dots} gap={22} size={1.3} color="rgba(148, 163, 184, 0.22)" />
          </ReactFlow>
        </PacketContext.Provider>
        {toast ? <StageToast tone={toast.tone} title={toast.title} detail={toast.detail} nonce={cursor} /> : null}
        {!liveMode && cursor < 0 ? (
          <div className="stage-hint">
            Live preview is off — press <strong>Run</strong> to animate your code.
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default function FlowCanvas() {
  return (
    <ReactFlowProvider>
      <FlowCanvasInner />
    </ReactFlowProvider>
  );
}
