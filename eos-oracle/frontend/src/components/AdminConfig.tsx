"use client";
import { useState, useEffect } from "react";
import { api } from "@/lib/api";
import type { KnowledgeBase } from "@/lib/types";

export default function AdminConfig({ kb, onSaved }: { kb: KnowledgeBase; onSaved: () => void }) {
  const [name, setName] = useState(kb.name);
  const [prompt, setPrompt] = useState(kb.system_prompt);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(kb.name);
    setPrompt(kb.system_prompt);
  }, [kb]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.updateKB(kb.dataset_name, {
        dataset_name: kb.dataset_name,
        name,
        system_prompt: prompt,
      });
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs text-[#94a3b8] mb-1 uppercase tracking-wider">App Title</label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full px-3 py-2 bg-[#0a0a1a] border border-[#374151] rounded-lg text-[#e2e8f0] text-sm focus:border-[#7c3aed] outline-none"
        />
      </div>
      <div>
        <label className="block text-xs text-[#94a3b8] mb-1 uppercase tracking-wider">System Prompt</label>
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={8}
          className="w-full px-3 py-2 bg-[#0a0a1a] border border-[#374151] rounded-lg text-[#e2e8f0] text-sm focus:border-[#7c3aed] outline-none resize-y"
        />
      </div>
      <button
        onClick={handleSave}
        disabled={saving}
        className="px-4 py-2 bg-[#7c3aed] text-white text-sm rounded-lg hover:bg-[#6d28d9] disabled:opacity-50 transition-colors"
      >
        {saving ? "Saving..." : "Save Changes"}
      </button>
    </div>
  );
}
