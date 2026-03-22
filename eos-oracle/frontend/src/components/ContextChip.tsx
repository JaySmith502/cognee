interface ContextChipProps {
  name: string;
  onRemove: () => void;
}

export default function ContextChip({ name, onRemove }: ContextChipProps) {
  return (
    <div className="flex items-center gap-2 px-3 py-1.5 bg-[#1e293b] border border-[#374151] rounded-lg text-sm">
      <div className="w-2.5 h-4 rounded-sm bg-[#f59e0b]/70" />
      <span className="text-[#e2e8f0]">{name}</span>
      <span className="text-[#64748b] text-xs">context only</span>
      <button
        onClick={onRemove}
        className="ml-1 text-[#475569] hover:text-[#94a3b8] transition-colors"
      >
        x
      </button>
    </div>
  );
}
