"use client";
import type { KnowledgeBase } from "@/lib/types";

export default function KBSelector({
  knowledgeBases,
  selected,
  onChange,
}: {
  knowledgeBases: KnowledgeBase[];
  selected: string[];
  onChange: (selected: string[]) => void;
}) {
  const toggle = (datasetName: string) => {
    if (selected.includes(datasetName)) {
      onChange(selected.filter((s) => s !== datasetName));
    } else {
      onChange([...selected, datasetName]);
    }
  };

  if (knowledgeBases.length <= 1) return null;

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="text-xs text-[#475569]">KBs:</span>
      {knowledgeBases.map((kb) => (
        <button
          key={kb.dataset_name}
          onClick={() => toggle(kb.dataset_name)}
          className={`px-2.5 py-1 rounded-full text-xs transition-colors ${
            selected.includes(kb.dataset_name)
              ? "bg-[#7c3aed]/80 text-white"
              : "bg-[#1e293b] text-[#94a3b8] hover:bg-[#374151]"
          }`}
        >
          {kb.name}
        </button>
      ))}
    </div>
  );
}
