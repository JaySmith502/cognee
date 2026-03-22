"use client";
import { useState, useRef } from "react";
import { api } from "@/lib/api";
import type { ContextDoc } from "@/lib/types";

export default function ChatInput({
  onSend,
  onAddContext,
  loading,
}: {
  onSend: (message: string) => void;
  onAddContext: (doc: ContextDoc) => void;
  loading: boolean;
}) {
  const [input, setInput] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const handleSend = () => {
    if (!input.trim() || loading) return;
    onSend(input.trim());
    setInput("");
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const result = await api.extractContext(file);
      onAddContext(result);
    } catch (err) {
      console.error("Failed to extract context:", err);
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <div className="flex items-center gap-2 px-3 py-2 bg-[#1e293b] border border-[#374151] rounded-xl">
      <button
        onClick={() => fileRef.current?.click()}
        className="w-8 h-8 flex items-center justify-center rounded-full border border-[#475569] text-[#94a3b8] hover:bg-[#374151] transition-colors text-lg"
      >
        +
      </button>
      <input
        ref={fileRef}
        type="file"
        className="hidden"
        accept=".pdf,.docx,.txt,.csv"
        onChange={handleFileSelect}
      />
      <input
        type="text"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && handleSend()}
        placeholder="Ask about your knowledge..."
        className="flex-1 bg-transparent text-[#e2e8f0] placeholder-[#475569] text-sm outline-none"
        disabled={loading}
      />
      <button
        onClick={handleSend}
        disabled={loading || !input.trim()}
        className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#7c3aed]/85 text-white disabled:opacity-40 transition-opacity text-sm"
      >
        &uarr;
      </button>
    </div>
  );
}
