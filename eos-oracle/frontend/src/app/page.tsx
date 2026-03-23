"use client";
import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import NavBar from "@/components/NavBar";
import Graph3D from "@/components/Graph3D";
import ChatPanel from "@/components/ChatPanel";
import { useGraphData } from "@/hooks/useGraphData";
import { useConfig } from "@/hooks/useConfig";

function HomeContent() {
  const searchParams = useSearchParams();
  const kbsParam = searchParams.get("kbs");
  const initialKBs = kbsParam ? kbsParam.split(",") : undefined;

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
            initialSelectedKBs={initialKBs}
          />
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center h-screen text-[#475569]">Loading...</div>}>
      <HomeContent />
    </Suspense>
  );
}
