"use client";
import { useRef, useCallback, useEffect, useMemo } from "react";
import dynamic from "next/dynamic";
import { neuralTheme, getNodeColor } from "@/lib/graph-theme";
import type { GraphNode } from "@/lib/types";
import GraphFocusBadge from "./GraphFocusBadge";

const ForceGraph3D = dynamic(() => import("react-force-graph-3d"), {
  ssr: false,
});

interface Graph3DProps {
  nodes: GraphNode[];
  edges: { source: string; target: string; relationship: string }[];
  focusedNodeIds?: string[];
  onNodeClick?: (node: GraphNode) => void;
}

export default function Graph3D({
  nodes,
  edges,
  focusedNodeIds = [],
  onNodeClick,
}: Graph3DProps) {
  const graphRef = useRef<any>(null);
  const focusSet = useMemo(() => new Set(focusedNodeIds), [focusedNodeIds]);
  const hasFocus = focusSet.size > 0;

  const graphData = useMemo(
    () => ({
      nodes: nodes.map((n) => ({ ...n })),
      links: edges.map((e) => ({
        source: e.source,
        target: e.target,
        relationship: e.relationship,
      })),
    }),
    [nodes, edges]
  );

  useEffect(() => {
    if (!graphRef.current || focusedNodeIds.length === 0) return;
    const graphNodes = graphRef.current.graphData().nodes;
    const matched = graphNodes.filter((n: any) => focusSet.has(n.id));
    if (matched.length === 0) return;

    const cx =
      matched.reduce((s: number, n: any) => s + (n.x || 0), 0) /
      matched.length;
    const cy =
      matched.reduce((s: number, n: any) => s + (n.y || 0), 0) /
      matched.length;
    const cz =
      matched.reduce((s: number, n: any) => s + (n.z || 0), 0) /
      matched.length;

    graphRef.current.cameraPosition(
      { x: cx, y: cy, z: cz + 200 },
      { x: cx, y: cy, z: cz },
      neuralTheme.focus.transitionMs
    );
  }, [focusedNodeIds, focusSet]);

  const handleBackgroundClick = useCallback(() => {
    if (graphRef.current && hasFocus) {
      graphRef.current.zoomToFit(neuralTheme.focus.transitionMs);
    }
  }, [hasFocus]);

  return (
    <div className="relative w-full h-full">
      <ForceGraph3D
        ref={graphRef}
        graphData={graphData}
        backgroundColor={neuralTheme.background}
        nodeVal={(node: any) => neuralTheme.nodeSize(node.connections || 0)}
        nodeColor={(node: any) => {
          const color = getNodeColor(
            node.type || "unknown",
            neuralTheme.palette
          );
          if (hasFocus && !focusSet.has(node.id)) {
            return `${color}20`;
          }
          return color;
        }}
        nodeOpacity={neuralTheme.nodeOpacity}
        linkColor={() =>
          `rgba(100, 116, 139, ${neuralTheme.edgeOpacity})`
        }
        linkWidth={neuralTheme.edgeWidth}
        linkOpacity={(link: any) => {
          if (!hasFocus) return neuralTheme.edgeOpacity;
          const src =
            typeof link.source === "object" ? link.source.id : link.source;
          const tgt =
            typeof link.target === "object" ? link.target.id : link.target;
          return focusSet.has(src) && focusSet.has(tgt)
            ? neuralTheme.edgeOpacity
            : neuralTheme.focus.dimOpacity;
        }}
        nodeLabel={(node: any) =>
          `<div style="background:#1e293b;padding:8px 12px;border-radius:6px;border:1px solid #374151;">
            <strong style="color:#e2e8f0;">${node.name}</strong><br/>
            <span style="color:#94a3b8;font-size:12px;">${node.type}</span>
            ${node.description ? `<br/><span style="color:#64748b;font-size:11px;">${node.description.slice(0, 100)}</span>` : ""}
          </div>`
        }
        onNodeClick={(node: any) => onNodeClick?.(node)}
        onBackgroundClick={handleBackgroundClick}
      />
      {hasFocus && (
        <GraphFocusBadge
          focused={focusedNodeIds.length}
          total={nodes.length}
        />
      )}
    </div>
  );
}
