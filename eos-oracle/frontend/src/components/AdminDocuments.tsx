"use client";
import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api";

export default function AdminDocuments({ datasetName }: { datasetName: string }) {
  const [docs, setDocs] = useState<any[]>([]);
  const [uploading, setUploading] = useState(false);
  const [rebuilding, setRebuilding] = useState(false);

  const refresh = useCallback(async () => {
    const result = await api.getDocuments();
    setDocs(result);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      await api.uploadDocument(file, datasetName);
      await refresh();
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: string) => {
    await api.deleteDocument(id);
    await refresh();
  };

  const handleRebuild = async () => {
    setRebuilding(true);
    try {
      await api.rebuildGraph(datasetName);
    } finally {
      setRebuilding(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <label className="px-4 py-2 bg-[#7c3aed] text-white text-sm rounded-lg hover:bg-[#6d28d9] cursor-pointer transition-colors">
          {uploading ? "Uploading..." : "Upload Document"}
          <input type="file" className="hidden" accept=".pdf,.docx,.txt,.csv" onChange={handleUpload} disabled={uploading} />
        </label>
        <button
          onClick={handleRebuild}
          disabled={rebuilding}
          className="px-4 py-2 bg-[#1e293b] text-[#94a3b8] text-sm rounded-lg border border-[#374151] hover:bg-[#374151] disabled:opacity-50 transition-colors"
        >
          {rebuilding ? "Rebuilding..." : "Rebuild Graph"}
        </button>
      </div>

      <div className="border border-[#374151] rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-[#111827]">
            <tr>
              <th className="px-4 py-2 text-left text-[#94a3b8] font-normal">Name</th>
              <th className="px-4 py-2 text-left text-[#94a3b8] font-normal">Dataset</th>
              <th className="px-4 py-2 text-right text-[#94a3b8] font-normal">Actions</th>
            </tr>
          </thead>
          <tbody>
            {docs.map((doc) => (
              <tr key={doc.id} className="border-t border-[#1e293b]">
                <td className="px-4 py-2 text-[#e2e8f0]">{doc.name}</td>
                <td className="px-4 py-2 text-[#64748b]">{datasetName}</td>
                <td className="px-4 py-2 text-right">
                  <button onClick={() => handleDelete(doc.id)} className="text-[#ef4444]/70 hover:text-[#ef4444] text-xs transition-colors">
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {docs.length === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-6 text-center text-[#475569]">No documents ingested yet</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
