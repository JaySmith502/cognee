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
