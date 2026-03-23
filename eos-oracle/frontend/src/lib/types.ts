export interface GraphNode {
  id: string;
  name: string;
  type: string;
  description: string;
  connections: number;
  kb_source?: string;
}

export interface GraphEdge {
  source: string;
  target: string;
  relationship: string;
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  referenced_nodes?: string[];
  traversal_stats?: TraversalStats;
  prompt_tokens?: number;
  completion_tokens?: number;
  model?: string;
  latency_ms?: number;
}

export interface TraversalStats {
  hops: number;
  nodes: number;
  edges: number;
}

export interface ContextDoc {
  name: string;
  content: string;
}

export interface KnowledgeBase {
  dataset_name: string;
  name: string;
  system_prompt: string;
}

export interface AppConfig {
  knowledge_bases: Record<string, { name: string; system_prompt: string }>;
  active_knowledge_bases: string[];
}

export interface KBSnapshot {
  dataset_name: string;
  display_name: string;
  node_count: number;
  edge_count: number;
  doc_count: number;
  last_cognify: string | null;
  updated_at: string;
}

export interface AggregateStats {
  total_queries: number;
  total_prompt_tokens: number;
  total_completion_tokens: number;
  total_tokens: number;
  estimated_cost: number;
  avg_latency_ms: number;
}

export interface QueryHistoryItem {
  id: number;
  query_text: string;
  datasets_queried: string[];
  context_doc_count: number;
  prompt_tokens: number;
  completion_tokens: number;
  model: string;
  latency_ms: number;
  timestamp: string;
}
