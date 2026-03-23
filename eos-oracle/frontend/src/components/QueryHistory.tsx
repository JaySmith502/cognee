"use client";
import { useState } from "react";
import type { QueryHistoryItem } from "@/lib/types";

function timeAgo(timestamp: string): string {
  const diff = Date.now() - new Date(timestamp).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export default function QueryHistory({ queries }: { queries: QueryHistoryItem[] }) {
  const [expanded, setExpanded] = useState(true);

  return (
    <div>
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-2 text-sm text-[#94a3b8] hover:text-[#e2e8f0] transition-colors mb-3"
      >
        <span className="text-xs">{expanded ? "▼" : "▶"}</span>
        Query History ({queries.length})
      </button>

      {expanded && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[#64748b] text-xs border-b border-[#334155]">
                <th className="text-left py-2 pr-4">Time</th>
                <th className="text-left py-2 pr-4">Question</th>
                <th className="text-left py-2 pr-4">KBs</th>
                <th className="text-right py-2 pr-4">Tokens</th>
                <th className="text-right py-2 pr-4">Latency</th>
                <th className="text-left py-2">Model</th>
              </tr>
            </thead>
            <tbody>
              {queries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-4 text-center text-[#475569]">
                    No queries yet
                  </td>
                </tr>
              ) : (
                queries.map((q) => (
                  <tr
                    key={q.id}
                    className="border-b border-[#1e293b] text-[#cbd5e1]"
                  >
                    <td className="py-2 pr-4 text-[#64748b] text-xs whitespace-nowrap">
                      {timeAgo(q.timestamp)}
                    </td>
                    <td className="py-2 pr-4 max-w-[200px] truncate">
                      {q.query_text}
                    </td>
                    <td className="py-2 pr-4 text-xs text-[#94a3b8]">
                      {q.datasets_queried.join(", ")}
                    </td>
                    <td className="py-2 pr-4 text-right text-xs">
                      {q.prompt_tokens} + {q.completion_tokens}
                    </td>
                    <td className="py-2 pr-4 text-right text-xs">
                      {(q.latency_ms / 1000).toFixed(1)}s
                    </td>
                    <td className="py-2 text-xs text-[#64748b]">{q.model}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
