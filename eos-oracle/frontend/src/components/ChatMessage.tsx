import type { ChatMessage as MessageType } from "@/lib/types";
import TraversalStats from "./TraversalStats";

function formatTokens(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
}

export default function ChatMessage({ message }: { message: MessageType }) {
  if (message.role === "user") {
    return (
      <div className="flex justify-start">
        <div className="max-w-[85%] px-4 py-3 bg-[#1e293b] rounded-xl text-[#e2e8f0] text-sm">
          {message.content}
        </div>
      </div>
    );
  }

  const hasTokenStats =
    message.prompt_tokens !== undefined && message.prompt_tokens > 0;

  return (
    <div className="flex justify-start">
      <div className="max-w-[95%] space-y-2">
        <div className="px-4 py-3 bg-[#0a0a1a] border border-[#1e293b] rounded-xl">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-2.5 h-2.5 rounded-full bg-[#22d3ee]/60" />
            <span className="text-sm font-semibold text-[#e2e8f0]">
              Oracle
            </span>
          </div>
          <div className="text-sm text-[#cbd5e1] whitespace-pre-wrap leading-relaxed">
            {message.content}
          </div>
        </div>
        {message.traversal_stats && (
          <TraversalStats stats={message.traversal_stats} />
        )}
        {hasTokenStats && (
          <div className="px-3 py-1.5 text-xs text-[#64748b]">
            ⚡ {formatTokens((message.prompt_tokens || 0) + (message.completion_tokens || 0))} tokens
            ({formatTokens(message.prompt_tokens || 0)} prompt + {formatTokens(message.completion_tokens || 0)} completion)
            {message.model ? ` · ${message.model}` : ""}
            {message.latency_ms ? ` · ${(message.latency_ms / 1000).toFixed(1)}s` : ""}
          </div>
        )}
      </div>
    </div>
  );
}
