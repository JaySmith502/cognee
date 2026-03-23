import type { AggregateStats } from "@/lib/types";

function formatTokens(n: number): string {
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
}

function formatCost(n: number): string {
  if (n === 0) return "$0.00";
  if (n < 0.01) return `~$${n.toFixed(4)}`;
  return `~$${n.toFixed(2)}`;
}

function formatLatency(ms: number): string {
  if (ms === 0) return "0s";
  return `${(ms / 1000).toFixed(1)}s`;
}

export default function StatsCards({ stats }: { stats: AggregateStats | null }) {
  if (!stats) {
    return (
      <div className="text-[#475569] text-sm">Unable to load stats</div>
    );
  }

  const cards = [
    { label: "Total Queries", value: String(stats.total_queries), color: "#22d3ee" },
    { label: "Tokens Used", value: formatTokens(stats.total_tokens), color: "#a78bfa" },
    {
      label: "Est. Cost",
      value: stats.estimated_cost >= 0 ? formatCost(stats.estimated_cost) : "N/A",
      color: "#10b981",
    },
    { label: "Avg Latency", value: formatLatency(stats.avg_latency_ms), color: "#f59e0b" },
  ];

  return (
    <div className="grid grid-cols-4 gap-4">
      {cards.map((card) => (
        <div
          key={card.label}
          className="bg-[#1e293b] rounded-lg p-4 border border-[#334155]"
        >
          <div className="text-2xl font-bold" style={{ color: card.color }}>
            {card.value}
          </div>
          <div className="text-xs text-[#64748b] mt-1">{card.label}</div>
        </div>
      ))}
    </div>
  );
}
