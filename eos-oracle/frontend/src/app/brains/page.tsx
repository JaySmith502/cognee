"use client";
import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import NavBar from "@/components/NavBar";
import BrainCard from "@/components/BrainCard";
import { api } from "@/lib/api";
import { useConfig } from "@/hooks/useConfig";
import type { KBSnapshot } from "@/lib/types";

export default function BrainsPage() {
  const router = useRouter();
  const { appTitle } = useConfig();
  const [snapshots, setSnapshots] = useState<KBSnapshot[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDataset, setNewDataset] = useState("");

  const loadSnapshots = useCallback(async () => {
    try {
      const data = await api.getKBSnapshots();
      setSnapshots(data.snapshots);
    } catch (e) {
      console.error("Failed to load KB snapshots:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Load cached snapshots immediately
    loadSnapshots();
    // Then refresh in background
    api.refreshKBSnapshots().then(() => loadSnapshots()).catch(console.error);
  }, [loadSnapshots]);

  const toggleSelect = (datasetName: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(datasetName)) {
        next.delete(datasetName);
      } else {
        next.add(datasetName);
      }
      return next;
    });
  };

  const handleRename = async (datasetName: string, newDisplayName: string) => {
    try {
      await api.renameKB(datasetName, newDisplayName);
      setSnapshots((prev) =>
        prev.map((s) =>
          s.dataset_name === datasetName
            ? { ...s, display_name: newDisplayName }
            : s
        )
      );
    } catch (e) {
      console.error("Failed to rename KB:", e);
      // Reload to revert
      loadSnapshots();
    }
  };

  const handleOpenSelected = () => {
    if (selected.size === 0) return;
    const kbs = Array.from(selected).join(",");
    router.push(`/?kbs=${kbs}`);
  };

  const handleCreate = async () => {
    if (!newName.trim() || !newDataset.trim()) return;
    try {
      await api.createKB({
        dataset_name: newDataset.trim(),
        name: newName.trim(),
        system_prompt: "You are a knowledgeable assistant.",
      });
      await api.refreshKBSnapshots();
      await loadSnapshots();
      setCreating(false);
      setNewName("");
      setNewDataset("");
      // Redirect to admin to upload docs
      router.push("/admin");
    } catch (e) {
      console.error("Failed to create KB:", e);
    }
  };

  return (
    <div className="flex flex-col h-screen bg-[#0a0a1a]">
      <NavBar title={appTitle} />
      <div className="flex-1 overflow-y-auto p-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl font-semibold text-[#e2e8f0]">My Brains</h1>
            <p className="text-sm text-[#64748b] mt-1">
              Select one or more knowledge graphs to explore
            </p>
          </div>
          <button
            onClick={handleOpenSelected}
            disabled={selected.size === 0}
            className="px-5 py-2 rounded-md text-sm font-semibold transition-all"
            style={{
              background: selected.size > 0 ? "#22d3ee" : "#334155",
              color: selected.size > 0 ? "#0a0a1a" : "#64748b",
              cursor: selected.size > 0 ? "pointer" : "not-allowed",
              opacity: selected.size > 0 ? 1 : 0.5,
            }}
          >
            Open Selected →
          </button>
        </div>

        {/* Card grid */}
        {loading ? (
          <div className="text-[#475569] text-center py-12">
            Loading brains...
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-4">
            {snapshots.map((snapshot, i) => (
              <BrainCard
                key={snapshot.dataset_name}
                snapshot={snapshot}
                index={i}
                selected={selected.has(snapshot.dataset_name)}
                onToggle={() => toggleSelect(snapshot.dataset_name)}
                onRename={(name) => handleRename(snapshot.dataset_name, name)}
              />
            ))}

            {/* Create new brain card */}
            {creating ? (
              <div className="rounded-xl p-5 border-2 border-dashed border-[#334155] bg-[#0f172a] space-y-3">
                <input
                  placeholder="Brain name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full bg-[#1e293b] border border-[#475569] rounded px-3 py-2 text-sm text-[#e2e8f0] outline-none focus:border-[#22d3ee]"
                  autoFocus
                />
                <input
                  placeholder="dataset_name (no spaces)"
                  value={newDataset}
                  onChange={(e) =>
                    setNewDataset(e.target.value.replace(/\s/g, "_").toLowerCase())
                  }
                  className="w-full bg-[#1e293b] border border-[#475569] rounded px-3 py-2 text-sm text-[#e2e8f0] outline-none focus:border-[#22d3ee]"
                />
                <div className="flex gap-2">
                  <button
                    onClick={handleCreate}
                    disabled={!newName.trim() || !newDataset.trim()}
                    className="px-4 py-1.5 bg-[#22d3ee] text-[#0a0a1a] rounded text-sm font-semibold disabled:opacity-40"
                  >
                    Create
                  </button>
                  <button
                    onClick={() => {
                      setCreating(false);
                      setNewName("");
                      setNewDataset("");
                    }}
                    className="px-4 py-1.5 text-[#94a3b8] text-sm hover:text-[#e2e8f0]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div
                onClick={() => setCreating(true)}
                className="rounded-xl p-5 border-2 border-dashed border-[#334155] bg-[#0f172a] flex flex-col items-center justify-center min-h-[180px] cursor-pointer hover:border-[#475569] transition-colors"
              >
                <div className="text-[#475569] text-3xl mb-2">+</div>
                <div className="text-[#64748b] text-sm">Create New Brain</div>
                <div className="text-[#475569] text-xs mt-1">
                  Upload docs to build a KG
                </div>
              </div>
            )}
          </div>
        )}

        <div className="text-[#475569] text-xs text-center mt-4">
          Double-click a brain name to rename it
        </div>
      </div>
    </div>
  );
}
