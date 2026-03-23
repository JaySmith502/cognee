"use client";
import { useRef, useCallback, useState, useMemo, useEffect } from "react";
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
  onClearFocus?: () => void;
}

export default function Graph3D({
  nodes,
  edges,
  focusedNodeIds = [],
  onNodeClick,
  onClearFocus,
}: Graph3DProps) {
  const graphRef = useRef<any>(null);
  const focusSet = useMemo(() => new Set(focusedNodeIds), [focusedNodeIds]);
  const hasFocus = focusSet.size > 0;

  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);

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

  // Task 2: Build neighbor lookup from edges
  const neighborMap = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const e of edges) {
      if (!map.has(e.source)) map.set(e.source, new Set());
      if (!map.has(e.target)) map.set(e.target, new Set());
      map.get(e.source)!.add(e.target);
      map.get(e.target)!.add(e.source);
    }
    return map;
  }, [edges]);

  // Task 2: Visible set = focused nodes + their direct neighbors
  const visibleSet = useMemo(() => {
    if (focusedNodeIds.length === 0) return null;
    const vis = new Set(focusedNodeIds);
    for (const id of focusedNodeIds) {
      const neighbors = neighborMap.get(id);
      if (neighbors) neighbors.forEach((n) => vis.add(n));
    }
    return vis;
  }, [focusedNodeIds, neighborMap]);

  // Neighbor count for badge
  const neighborCount = useMemo(() => {
    if (!visibleSet) return 0;
    return visibleSet.size - focusedNodeIds.length;
  }, [visibleSet, focusedNodeIds]);

  // Animate camera when focusedNodeIds changes (e.g. from chat response)
  // Skip if only 1 node focused (that's a direct click, handled in onNodeClick)
  const prevFocusRef = useRef<string[]>([]);
  useEffect(() => {
    const prev = prevFocusRef.current;
    prevFocusRef.current = focusedNodeIds;

    if (!graphRef.current || focusedNodeIds.length === 0) return;
    // Skip if same as before (avoids re-triggering on re-renders)
    if (JSON.stringify(prev) === JSON.stringify(focusedNodeIds)) return;

    // Find the focused nodes in the graph's internal data
    const fg = graphRef.current;
    try {
      // For chat responses with multiple referenced nodes, zoom to fit them
      if (focusedNodeIds.length > 1) {
        // Find the first focused node to look at
        const firstFocused = graphData.nodes.find((n: any) => focusSet.has(n.id)) as any;
        if (firstFocused && firstFocused.x !== undefined) {
          const distance = 250;
          const distRatio = 1 + distance / Math.hypot(firstFocused.x, firstFocused.y, firstFocused.z || 0);
          fg.cameraPosition(
            { x: firstFocused.x * distRatio, y: firstFocused.y * distRatio, z: (firstFocused.z || 0) * distRatio },
            { x: firstFocused.x, y: firstFocused.y, z: firstFocused.z || 0 },
            neuralTheme.focus.transitionMs
          );
        }
      }
    } catch {
      // Silently handle
    }
  }, [focusedNodeIds, focusSet, graphData.nodes]);

  const handleBackgroundClick = useCallback(() => {
    setSelectedNode(null);
    if (onClearFocus) {
      onClearFocus();
    }
    if (graphRef.current) {
      try {
        if (typeof graphRef.current.zoomToFit === "function") {
          graphRef.current.zoomToFit(neuralTheme.focus.transitionMs);
        }
      } catch {
        // Silently handle
      }
    }
  }, [onClearFocus]);

  return (
    <div className="relative w-full h-full overflow-hidden" style={{ position: "relative" }}>
      <ForceGraph3D
        width={typeof window !== "undefined" ? window.innerWidth * 0.6 : 800}
        height={typeof window !== "undefined" ? window.innerHeight - 44 : 600}
        ref={graphRef}
        graphData={graphData}
        backgroundColor={neuralTheme.background}
        nodeVal={(node: any) => {
          const baseSize = neuralTheme.nodeSize(node.connections || 0);
          // Make the clicked node slightly larger
          if (hasFocus && focusSet.has(node.id)) return baseSize * 1.5;
          return baseSize;
        }}
        nodeColor={(node: any) => {
          const color = getNodeColor(
            node.type || "unknown",
            neuralTheme.palette
          );
          if (hasFocus) {
            if (focusSet.has(node.id)) {
              // Clicked node: full bright color
              return color;
            }
            if (visibleSet && visibleSet.has(node.id)) {
              // Neighbor: full color
              return color;
            }
            // Not in visible set: dimmed (hex + ~35% alpha)
            return `${color}59`;
          }
          return color;
        }}
        nodeOpacity={neuralTheme.nodeOpacity}
        linkColor={(link: any) => {
          if (!hasFocus) return `rgba(100, 116, 139, ${neuralTheme.edgeOpacity})`;
          const src =
            typeof link.source === "object" ? link.source.id : link.source;
          const tgt =
            typeof link.target === "object" ? link.target.id : link.target;
          if (visibleSet && visibleSet.has(src) && visibleSet.has(tgt)) {
            return `rgba(100, 116, 139, ${neuralTheme.edgeOpacity})`;
          }
          return `rgba(100, 116, 139, ${neuralTheme.focus.dimOpacity})`;
        }}
        linkWidth={neuralTheme.edgeWidth}
        linkOpacity={neuralTheme.edgeOpacity}
        nodeLabel={(node: any) =>
          `<div style="background:#1e293b;padding:8px 12px;border-radius:6px;border:1px solid #374151;">
            <strong style="color:#e2e8f0;">${node.name}</strong><br/>
            <span style="color:#94a3b8;font-size:12px;">${node.type}</span>
            ${node.description ? `<br/><span style="color:#64748b;font-size:11px;">${node.description.slice(0, 100)}</span>` : ""}
          </div>`
        }
        onNodeClick={(node: any) => {
          // Task 1: Camera animation using node's simulated x/y/z
          const distance = 175;
          const distRatio = 1 + distance / Math.hypot(node.x, node.y, node.z);
          if (graphRef.current) {
            graphRef.current.cameraPosition(
              { x: node.x * distRatio, y: node.y * distRatio, z: node.z * distRatio },
              { x: node.x, y: node.y, z: node.z },
              800
            );
          }
          // Task 3: Set selected node for persistent label
          setSelectedNode({
            id: node.id,
            name: node.name,
            type: node.type,
            description: node.description,
            connections: node.connections || 0,
          });
          onNodeClick?.(node);
        }}
        onBackgroundClick={handleBackgroundClick}
      />

      {/* Task 3: Persistent node label overlay */}
      {selectedNode && (
        <div className="absolute top-4 left-4 px-4 py-3 bg-[#1e293b]/90 backdrop-blur border border-[#374151] rounded-lg max-w-xs">
          <div className="text-[#e2e8f0] font-semibold text-sm">{selectedNode.name}</div>
          <div className="text-[#94a3b8] text-xs mt-1">{selectedNode.type}</div>
          {selectedNode.description && (
            <div className="text-[#64748b] text-xs mt-2 line-clamp-3">{selectedNode.description}</div>
          )}
          <div className="text-[#22d3ee]/60 text-xs mt-2">
            {selectedNode.connections} connections
          </div>
        </div>
      )}

      {/* Task 2: Updated focus badge with neighbor count */}
      {hasFocus && (
        <GraphFocusBadge
          focused={focusedNodeIds.length}
          neighbors={neighborCount}
          total={nodes.length}
        />
      )}
    </div>
  );
}
