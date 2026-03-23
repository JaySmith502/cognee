from pydantic import BaseModel


class ChatRequest(BaseModel):
    question: str
    context_docs: list[dict] = []  # [{name: str, content: str}]
    knowledge_bases: list[str] = []  # dataset names to query


class TraversalStats(BaseModel):
    hops: int = 0
    nodes: int = 0
    edges: int = 0


class ChatResponse(BaseModel):
    response: str
    referenced_nodes: list[str] = []
    traversal_stats: TraversalStats = TraversalStats()
    prompt_tokens: int = 0
    completion_tokens: int = 0
    model: str = ""
    latency_ms: int = 0


class GraphNode(BaseModel):
    id: str
    name: str
    type: str = "unknown"
    description: str = ""
    connections: int = 0
    kb_source: str = ""


class GraphEdge(BaseModel):
    source: str
    target: str
    relationship: str = ""


class GraphData(BaseModel):
    nodes: list[GraphNode]
    edges: list[GraphEdge]


class DocumentInfo(BaseModel):
    id: str
    name: str
    dataset_name: str
    status: str = "ingested"


class KnowledgeBaseConfig(BaseModel):
    dataset_name: str
    name: str
    system_prompt: str


class AppConfig(BaseModel):
    knowledge_bases: dict[str, dict]
    active_knowledge_bases: list[str]
