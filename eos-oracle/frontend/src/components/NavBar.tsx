import Link from "next/link";

export default function NavBar({ title }: { title: string }) {
  return (
    <nav className="flex items-center justify-between px-5 h-11 bg-[#111827] border-b border-[#1e293b]">
      <div className="flex items-center gap-3">
        <div className="w-3.5 h-3.5 rounded-full bg-[#22d3ee]/80" />
        <span className="font-bold text-[#e2e8f0] text-sm">{title}</span>
      </div>
      <div className="flex items-center gap-3">
        <Link
          href="/"
          className="px-3 py-1 text-sm text-[#94a3b8] hover:text-[#e2e8f0] transition-colors"
        >
          Knowledge Graph
        </Link>
        <Link
          href="/brains"
          className="px-3 py-1 text-sm text-[#94a3b8] hover:text-[#e2e8f0] transition-colors"
        >
          Brains
        </Link>
        <Link
          href="/admin"
          className="px-3 py-1.5 text-sm text-[#94a3b8] bg-[#1e293b] border border-[#374151] rounded hover:bg-[#374151] transition-colors"
        >
          Admin
        </Link>
      </div>
    </nav>
  );
}
