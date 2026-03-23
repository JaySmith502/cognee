"use client";
import { useState } from "react";
import NavBar from "@/components/NavBar";
import Graph3D from "@/components/Graph3D";
import ChatPanel from "@/components/ChatPanel";
import { useGraphData } from "@/hooks/useGraphData";
import { useConfig } from "@/hooks/useConfig";

export default function Home() {
  const { data, loading } = useGraphData();
  const { knowledgeBases, appTitle } = useConfig();
  const [focusedNodeIds, setFocusedNodeIds] = useState<string[]>([]);

  return (
    <div className="flex flex-col h-screen">
      <NavBar title={appTitle} />
      <div className="flex flex-1 overflow-hidden">
        <div className="w-[60%] h-full relative">
          {loading ? (
            <div className="flex items-center justify-center h-full text-[#475569]">
              Loading graph...
            </div>
          ) : (
            <Graph3D
              nodes={data.nodes}
              edges={data.edges}
              focusedNodeIds={focusedNodeIds}
              onNodeClick={(node) => setFocusedNodeIds([node.id])}
              onClearFocus={() => setFocusedNodeIds([])}
            />
          )}
        </div>
        <div className="w-px bg-[#1e293b]" />
        <div className="w-[40%] h-full">
          <ChatPanel
            knowledgeBases={knowledgeBases}
            onFocusNodes={setFocusedNodeIds}
          />
        </div>
      </div>
    </div>
  );
}
