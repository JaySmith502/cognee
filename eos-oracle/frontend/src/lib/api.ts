import type { AggregateStats, QueryHistoryItem, KBSnapshot } from "./types";

const API_BASE = "";

async function fetchJSON<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, init);
  if (!res.ok) throw new Error(`API error: ${res.status}`);
  return res.json();
}

export const api = {
  health: () => fetchJSON<{ status: string; title: string }>("/api/health"),

  getGraph: () => fetchJSON<{ nodes: any[]; edges: any[] }>("/api/graph"),

  chat: (question: string, contextDocs: any[], knowledgeBases: string[]) =>
    fetchJSON<{ response: string; referenced_nodes: string[]; traversal_stats: any; prompt_tokens?: number; completion_tokens?: number; model?: string; latency_ms?: number }>(
      "/api/chat",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question,
          context_docs: contextDocs,
          knowledge_bases: knowledgeBases,
        }),
      }
    ),

  getDocuments: () => fetchJSON<any[]>("/api/documents"),

  uploadDocument: (file: File, datasetName: string) => {
    const form = new FormData();
    form.append("file", file);
    form.append("dataset_name", datasetName);
    return fetchJSON<any>("/api/documents/upload", { method: "POST", body: form });
  },

  deleteDocument: (id: string) =>
    fetchJSON<any>(`/api/documents/${id}`, { method: "DELETE" }),

  rebuildGraph: (datasetName: string) => {
    const form = new FormData();
    form.append("dataset_name", datasetName);
    return fetchJSON<any>("/api/documents/rebuild", { method: "POST", body: form });
  },

  extractContext: async (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return fetchJSON<{ name: string; content: string }>("/api/context/extract", {
      method: "POST",
      body: form,
    });
  },

  getConfig: () => fetchJSON<any>("/api/config"),
  updateConfig: (config: any) =>
    fetchJSON<any>("/api/config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(config),
    }),

  getKnowledgeBases: () => fetchJSON<any[]>("/api/knowledge-bases"),
  createKB: (kb: any) =>
    fetchJSON<any>("/api/knowledge-bases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(kb),
    }),
  updateKB: (datasetName: string, kb: any) =>
    fetchJSON<any>(`/api/knowledge-bases/${datasetName}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(kb),
    }),
  deleteKB: (datasetName: string) =>
    fetchJSON<any>(`/api/knowledge-bases/${datasetName}`, { method: "DELETE" }),

  // Stats endpoints
  getAggregateStats: () =>
    fetchJSON<AggregateStats>("/api/stats/aggregate"),

  getQueryHistory: () =>
    fetchJSON<{ queries: QueryHistoryItem[] }>("/api/stats/queries"),

  getKBSnapshots: () =>
    fetchJSON<{ snapshots: KBSnapshot[] }>("/api/stats/kb"),

  getKBSnapshot: (name: string) =>
    fetchJSON<KBSnapshot>(`/api/stats/kb/${name}`),

  refreshKBSnapshots: () =>
    fetchJSON<{ snapshots: KBSnapshot[] }>("/api/stats/kb/refresh", { method: "POST" }),

  renameKB: (datasetName: string, displayName: string) =>
    fetchJSON<any>(`/api/stats/kb/${datasetName}/rename`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ display_name: displayName }),
    }),
};
