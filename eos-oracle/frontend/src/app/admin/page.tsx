"use client";
import { useState } from "react";
import NavBar from "@/components/NavBar";
import AdminConfig from "@/components/AdminConfig";
import AdminDocuments from "@/components/AdminDocuments";
import AdminKBList from "@/components/AdminKBList";
import StatsCards from "@/components/StatsCards";
import QueryHistory from "@/components/QueryHistory";
import { useConfig } from "@/hooks/useConfig";
import { useStats } from "@/hooks/useStats";

export default function AdminPage() {
  const { knowledgeBases, appTitle, refresh } = useConfig();
  const [activeKB, setActiveKB] = useState<string>("eos_knowledge");

  const currentKB = knowledgeBases.find((kb) => kb.dataset_name === activeKB) || knowledgeBases[0];
  const { aggregate, queries, loading: statsLoading } = useStats();

  return (
    <div className="flex flex-col h-screen">
      <NavBar title={appTitle} />
      <div className="flex flex-1 overflow-hidden">
        <div className="w-64 p-4 bg-[#0f172a] border-r border-[#1e293b] overflow-y-auto">
          <AdminKBList
            knowledgeBases={knowledgeBases}
            activeKB={activeKB}
            onSelect={setActiveKB}
            onRefresh={refresh}
          />
        </div>
        <div className="flex-1 overflow-y-auto p-6 space-y-8">
          {currentKB ? (
            <>
              <section>
                <h2 className="text-lg font-semibold text-[#e2e8f0] mb-4">
                  Dashboard
                </h2>
                {statsLoading ? (
                  <div className="text-[#475569] text-sm">Loading stats...</div>
                ) : (
                  <div className="space-y-6">
                    <StatsCards stats={aggregate} />
                    <QueryHistory queries={queries} />
                  </div>
                )}
              </section>
              <section>
                <h2 className="text-lg font-semibold text-[#e2e8f0] mb-4">Configuration</h2>
                <AdminConfig kb={currentKB} onSaved={refresh} />
              </section>
              <section>
                <h2 className="text-lg font-semibold text-[#e2e8f0] mb-4">Documents</h2>
                <AdminDocuments datasetName={activeKB} />
              </section>
            </>
          ) : (
            <div className="text-[#475569]">No knowledge base selected</div>
          )}
        </div>
      </div>
    </div>
  );
}
