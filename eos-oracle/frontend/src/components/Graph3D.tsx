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

    // Find the clicked node's position from the graph instance
    try {
      const fg = graphRef.current;
      // react-force-graph stores node positions directly on the node objects
      // passed via graphData — try to find them
      const clickedNode = nodes.find((n) => focusSet.has(n.id));
      if (!clickedNode) return;

      // The node object in the scene has x/y/z after force simulation
      // Use cameraPosition to zoom toward it if available
      if (typeof fg.cameraPosition === "function") {
        fg.cameraPosition(
          { x: 0, y: 0, z: 300 }, // camera position
          { x: 0, y: 0, z: 0 },   // look-at
          neuralTheme.focus.transitionMs
        );
      }
    } catch {
      // Silently handle if ref API differs
    }
  }, [focusedNodeIds, focusSet, nodes]);

  const handleBackgroundClick = useCallback(() => {
    if (graphRef.current && hasFocus) {
      try {
        if (typeof graphRef.current.zoomToFit === "function") {
          graphRef.current.zoomToFit(neuralTheme.focus.transitionMs);
        }
      } catch {
        // Silently handle
      }
    }
  }, [hasFocus]);

  return (
    <div className="relative w-full h-full overflow-hidden" style={{ position: "relative" }}>
      <ForceGraph3D
        width={typeof window !== "undefined" ? window.innerWidth * 0.6 : 800}
        height={typeof window !== "undefined" ? window.innerHeight - 44 : 600}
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
