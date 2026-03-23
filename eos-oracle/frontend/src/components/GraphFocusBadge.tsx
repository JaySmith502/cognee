export default function GraphFocusBadge({
  focused,
  neighbors,
  total,
}: {
  focused: number;
  neighbors: number;
  total: number;
}) {
  return (
    <div className="absolute bottom-4 left-4 px-3 py-1.5 bg-[#1e293b] border border-[#22d3ee]/30 rounded-md text-sm text-[#22d3ee]/80">
      Focused: {focused} + {neighbors} neighbors of {total} nodes
    </div>
  );
}
