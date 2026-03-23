"use client";
import { useState, useRef } from "react";
import type { KBSnapshot } from "@/lib/types";

const PALETTE = ["#22d3ee", "#a78bfa", "#f59e0b", "#10b981", "#f472b6"];

interface BrainCardProps {
  snapshot: KBSnapshot;
  index: number;
  selected: boolean;
  onToggle: () => void;
  onRename: (newName: string) => void;
}

export default function BrainCard({
  snapshot,
  index,
  selected,
  onToggle,
  onRename,
}: BrainCardProps) {
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState(snapshot.display_name);
  const inputRef = useRef<HTMLInputElement>(null);
  const color = PALETTE[index % PALETTE.length];

  const handleDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setEditing(true);
    setEditValue(snapshot.display_name);
    setTimeout(() => inputRef.current?.select(), 0);
  };

  const handleRenameSubmit = () => {
    setEditing(false);
    const trimmed = editValue.trim();
    if (trimmed && trimmed !== snapshot.display_name) {
      onRename(trimmed);
    } else {
      setEditValue(snapshot.display_name);
    }
  };

  const lastBuilt = snapshot.last_cognify
    ? new Date(snapshot.last_cognify).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "Never";

  return (
    <div
      onClick={onToggle}
      className="relative cursor-pointer rounded-xl p-5 transition-all"
      style={{
        background: "#1e293b",
        border: `2px solid ${selected ? "#22d3ee" : "#334155"}`,
      }}
    >
      {/* Selection checkbox */}
      <div
        className="absolute top-3 right-3 w-5 h-5 rounded flex items-center justify-center"
        style={{
          background: selected ? "#22d3ee" : "transparent",
          border: selected ? "none" : "2px solid #475569",
        }}
      >
        {selected && (
          <span className="text-[#0a0a1a] text-xs font-bold">✓</span>
        )}
      </div>

      {/* Brain icon */}
      <div className="text-3xl mb-2" style={{ color }}>
        ⬡
      </div>

      {/* Display name (double-click to edit) */}
      {editing ? (
        <input
          ref={inputRef}
          value={editValue}
          onChange={(e) => setEditValue(e.target.value)}
          onBlur={handleRenameSubmit}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleRenameSubmit();
            if (e.key === "Escape") {
              setEditing(false);
              setEditValue(snapshot.display_name);
            }
          }}
          onClick={(e) => e.stopPropagation()}
          className="bg-[#0f172a] border border-[#475569] rounded px-2 py-1 text-[#e2e8f0] text-base font-semibold w-full outline-none focus:border-[#22d3ee]"
          autoFocus
        />
      ) : (
        <div
          onDoubleClick={handleDoubleClick}
          className="text-[#e2e8f0] text-base font-semibold"
        >
          {snapshot.display_name}
        </div>
      )}

      <div className="text-[#64748b] text-xs mt-1">{snapshot.dataset_name}</div>

      {/* Stats row */}
      <div className="flex gap-4 mt-4 pt-3 border-t border-[#334155]">
        <div className="text-center">
          <div className="text-[#22d3ee] text-lg font-semibold">
            {snapshot.node_count.toLocaleString()}
          </div>
          <div className="text-[#64748b] text-[11px]">nodes</div>
        </div>
        <div className="text-center">
          <div className="text-[#a78bfa] text-lg font-semibold">
            {snapshot.edge_count.toLocaleString()}
          </div>
          <div className="text-[#64748b] text-[11px]">edges</div>
        </div>
        <div className="text-center">
          <div className="text-[#f59e0b] text-lg font-semibold">
            {snapshot.doc_count}
          </div>
          <div className="text-[#64748b] text-[11px]">docs</div>
        </div>
      </div>

      <div className="text-[#475569] text-[11px] mt-3">
        Last built: {lastBuilt}
      </div>
    </div>
  );
}
