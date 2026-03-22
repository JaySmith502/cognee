import type { TraversalStats as Stats } from "@/lib/types";

export default function TraversalStats({ stats }: { stats: Stats }) {
  return (
    <div className="px-3 py-1.5 bg-[#1e293b]/50 rounded text-xs text-[#475569]">
      Graph traversal: {stats.hops} hops &middot; {stats.nodes} nodes &middot;{" "}
      {stats.edges} edges
    </div>
  );
}
