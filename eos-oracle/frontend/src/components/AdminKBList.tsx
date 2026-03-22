"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import type { KnowledgeBase } from "@/lib/types";

export default function AdminKBList({
  knowledgeBases,
  activeKB,
  onSelect,
  onRefresh,
}: {
  knowledgeBases: KnowledgeBase[];
  activeKB: string;
  onSelect: (datasetName: string) => void;
  onRefresh: () => void;
}) {
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDataset, setNewDataset] = useState("");

  const handleCreate = async () => {
    if (!newName || !newDataset) return;
    await api.createKB({
      dataset_name: newDataset,
      name: newName,
      system_prompt: "You are a knowledgeable assistant. Use the knowledge graph to provide detailed, relationship-aware answers.",
    });
    setShowCreate(false);
    setNewName("");
    setNewDataset("");
    onRefresh();
  };

  const handleDelete = async (datasetName: string) => {
    await api.deleteKB(datasetName);
    onRefresh();
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-xs text-[#94a3b8] uppercase tracking-wider">Knowledge Bases</h3>
        <button onClick={() => setShowCreate(!showCreate)} className="text-xs text-[#7c3aed] hover:text-[#a78bfa] transition-colors">
          + New
        </button>
      </div>

      {showCreate && (
        <div className="p-3 bg-[#0a0a1a] border border-[#374151] rounded-lg space-y-2">
          <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Display name" className="w-full px-2 py-1.5 bg-[#1e293b] border border-[#374151] rounded text-sm text-[#e2e8f0] outline-none" />
          <input value={newDataset} onChange={(e) => setNewDataset(e.target.value)} placeholder="Dataset key (e.g., eos_knowledge)" className="w-full px-2 py-1.5 bg-[#1e293b] border border-[#374151] rounded text-sm text-[#e2e8f0] outline-none" />
          <button onClick={handleCreate} className="px-3 py-1.5 bg-[#7c3aed] text-white text-xs rounded hover:bg-[#6d28d9] transition-colors">Create</button>
        </div>
      )}

      {knowledgeBases.map((kb) => (
        <button
          key={kb.dataset_name}
          onClick={() => onSelect(kb.dataset_name)}
          className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-colors ${
            activeKB === kb.dataset_name
              ? "bg-[#7c3aed]/20 border border-[#7c3aed]/40 text-[#e2e8f0]"
              : "bg-[#1e293b] border border-[#374151] text-[#94a3b8] hover:bg-[#374151]"
          }`}
        >
          <span>{kb.name}</span>
          {knowledgeBases.length > 1 && (
            <span
              onClick={(e) => { e.stopPropagation(); handleDelete(kb.dataset_name); }}
              className="text-xs text-[#ef4444]/50 hover:text-[#ef4444] transition-colors"
            >
              x
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
