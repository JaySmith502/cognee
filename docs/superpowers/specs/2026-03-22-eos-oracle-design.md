# EOS Oracle — Design Spec

## Purpose

A polished demo web app that showcases cognee's knowledge graph as an "oracle brain" for EOS (Entrepreneurial Operating System) content. Ingests Gino Wickman's 5 EOS books into a dense knowledge graph (hundreds/thousands of nodes), then provides graph-backed chat that surfaces multi-hop relationship insights — demonstrating the difference between knowledge graph reasoning and traditional RAG semantic search.

The target audience is EOS implementors and enthusiasts. The "wow moment" is: upload an L10 meeting transcript as ephemeral context, ask a question, and the AI traverses the EOS knowledge graph to surface deep cross-book insights the user didn't know to ask for.

## Architecture

### Monorepo Structure

```
eos-oracle/
├── backend/              # FastAPI server wrapping cognee SDK
│   ├── main.py           # FastAPI app entry point
│   ├── routers/
│   │   ├── chat.py       # Chat endpoint (KG search + LLM completion)
│   │   ├── documents.py  # Admin: upload/delete/list KG documents
│   │   └── graph.py      # Graph data endpoint for visualization
│   ├── services/
│   │   ├── cognee_service.py   # Wrapper around cognee add/cognify/search/delete
│   │   └── chat_service.py     # Orchestrates KG search + ephemeral context + LLM
│   └── requirements.txt
├── frontend/             # Next.js app
│   ├── src/
│   │   ├── app/
│   │   │   ├── page.tsx          # Main view (graph + chat split panel)
│   │   │   └── admin/page.tsx    # Admin panel
│   │   ├── components/
│   │   │   ├── Graph3D.tsx       # react-force-graph-3d with neural styling
│   │   │   ├── ChatPanel.tsx     # Chat window with context doc support
│   │   │   ├── ChatInput.tsx     # Input with + button for context docs
│   │   │   ├── ContextChip.tsx   # Removable "context only" badge
│   │   │   └── AdminPanel.tsx    # Document management UI
│   │   └── lib/
│   │       ├── api.ts            # Backend API client
│   │       └── graph-theme.ts    # Neural network visual config
│   ├── package.json
│   └── tailwind.config.ts
└── README.md
```

### Tech Stack

- **Backend**: FastAPI (Python), wrapping cognee's SDK directly (add, cognify, search, delete, get_graph_data)
- **Frontend**: Next.js 14, React, Tailwind CSS, TypeScript
- **Graph Rendering**: react-force-graph-3d (WebGL/Three.js — handles 1000+ nodes, supports custom node/edge rendering and camera animation)
- **LLM**: OpenAI gpt-4o-mini via cognee's LLM gateway (already configured in .env)
- **Databases**: cognee defaults — SQLite (relational), LanceDB (vector), Kuzu (graph). No external services needed.

## Core Features

### 1. Knowledge Graph Visualization (Main View — Left Panel)

The graph occupies the left ~60% of the viewport.

**Visual style — Neural Network:**
- Dark background (#0a0a1a)
- Nodes: bright neon cores (cyan #22d3ee, purple #a78bfa) with white center highlights and wide pulse halos via radial gradients
- Node size: proportional to connection count (degree centrality)
- Edges: solid lines with colored opacity (from style A), not thin wireframes — edges should feel like they carry weight between concepts
- Color mapping: node categories get distinct colors (e.g., EOS Components = cyan, Practices = purple, People/Roles = amber)

**Interactions:**
- 3D rotation, zoom, pan (built into react-force-graph-3d)
- Hover node: show tooltip with entity name, type, and description
- Click node: highlight connected subgraph, dim the rest
- **Focus on response**: when AI chat references specific nodes, the camera smoothly animates to center those nodes, they pulse brighter, non-relevant nodes dim. A badge shows "Focused: N of M nodes". Click background to reset to full view.

**Data source:** Backend endpoint `GET /api/graph` returns the full node/edge list from cognee's graph engine. Frontend polls or refreshes after cognify operations.

### 2. Chat Panel (Main View — Right Panel)

The chat occupies the right ~40% of the viewport.

**Chat flow:**
1. User types a question (optionally with context docs attached)
2. Backend receives question + any context doc content
3. Backend calls `cognee.search(query, query_type="GRAPH_COMPLETION")` to retrieve graph-backed context
4. Backend constructs a prompt: system prompt (EOS oracle persona) + graph context + ephemeral doc content + user question
5. LLM generates response with references to specific graph nodes/edges
6. Response includes structured metadata: nodes referenced, traversal stats (hops, node count, edge count)
7. Frontend renders response and triggers graph focus animation

**Context documents (+ button):**
- Click `+` in chat input → file picker (accepts .pdf, .docx, .txt, .csv)
- Selected file appears as a removable chip above the input, labeled "context only"
- File content is extracted client-side (or sent to backend for extraction) and included in the LLM prompt as ephemeral context
- NOT ingested into the knowledge graph
- Multiple context docs can be attached simultaneously
- Chips persist for the chat session; user can remove them anytime

**Response display:**
- AI responses show the oracle icon + "EOS Oracle" header
- Referenced concepts are highlighted (colored text matching graph node colors)
- Each response shows traversal metadata: "Graph traversal: N hops, N nodes, N edges"
- Clicking a referenced concept in the response focuses the graph on that node

### 3. Admin Panel (Separate Page via Nav)

Accessed via "Admin" link in the top nav bar. Manages the knowledge graph content.

**Features:**
- **System Prompt Editor**: editable textarea for the AI persona/system prompt. Saved to the active knowledge base config. This is the primary lever for adapting the app to different domains — an EOS consultant, a SPIN Selling coach, a Six Sigma black belt, a Harry Potter tutor. Changes take effect immediately on next chat message.
- **App Title**: editable field that controls the name shown in the nav bar ("EOS Oracle", "Sales Coach", etc.)
- **Document list**: table showing all ingested documents (name, date added, status, node/edge count contribution)
- **Upload**: dropzone for PDFs/docs → calls `cognee.add()` then `cognee.cognify()` to ingest into KG
- **Delete**: remove individual documents from the KG
- **Rebuild**: re-run `cognee.cognify()` on all documents (useful after deletes or config changes)
- **Stats**: total node count, edge count, document count

Design deferred to implementation — straightforward CRUD table with upload dropzone and config section at top.

## Data Flow

### Book Ingestion (Admin)
```
User uploads PDF → POST /api/documents/upload
  → Backend: cognee.add(file, dataset_name="eos_knowledge")
  → Backend: cognee.cognify()
  → Returns: {status, nodes_added, edges_added}
  → Frontend: refresh graph visualization
```

### Chat with Context Doc
```
User attaches L10.docx via + button (ephemeral, client-side)
User asks: "Which rocks relate to the Traction component?"
  → POST /api/chat {question, context_docs: [{name, content}]}
  → Backend: cognee.search(question, query_type="GRAPH_COMPLETION")
  → Backend: build prompt with graph results + ephemeral doc content
  → Backend: LLM completion with EOS oracle persona
  → Backend: extract referenced node IDs from response
  → Returns: {response, referenced_nodes: [...], traversal_stats: {hops, nodes, edges}}
  → Frontend: render response + focus graph on referenced nodes
```

### Graph Data
```
Frontend loads → GET /api/graph
  → Backend: graph_engine.get_graph_data()
  → Returns: {nodes: [{id, name, type, description, connections}], edges: [{source, target, relationship}]}
  → Frontend: render with react-force-graph-3d using neural theme
```

## API Endpoints

| Method | Path | Purpose |
|--------|------|---------|
| GET | /api/graph | Full graph node/edge data for visualization |
| POST | /api/chat | Send question + optional context docs, get graph-backed response |
| GET | /api/documents | List ingested documents |
| POST | /api/documents/upload | Upload and ingest document into KG |
| DELETE | /api/documents/{id} | Remove document from KG |
| POST | /api/documents/rebuild | Re-run cognify on all documents |
| GET | /api/config | Get current knowledge base config (name, system prompt) |
| PUT | /api/config | Update knowledge base config (name, system prompt) |

## Initial Data

Five EOS books pre-ingested on first run:
- Get a Grip - Gino Wickman.pdf
- How to be a Great Boss - Gino Wickman.pdf
- Rocket Fuel - Gino Wickman.pdf
- Traction - Gino Wickman.pdf (note: filename has typo "Gno")
- What the Heck is EOS - Gino Wickman.pdf

Source: `~/Documents/3 Resources/Books/EOS/`

## Graph Theme Configuration

```typescript
// graph-theme.ts
const neuralTheme = {
  background: '#0a0a1a',
  nodeColors: {
    concept: '#22d3ee',    // cyan — EOS components, principles
    practice: '#a78bfa',   // purple — meetings, processes, tools
    role: '#f59e0b',       // amber — people, seats, responsibilities
    document: '#10b981',   // emerald — source documents
  },
  nodeGlow: {
    radius: (node) => node.connections * 2 + 10,
    opacity: 0.5,
  },
  edgeStyle: {
    color: (edge) => sourceNodeColor,
    opacity: 0.35,
    width: 1.5,
  },
  focus: {
    dimOpacity: 0.12,
    brightOpacity: 1.0,
    transitionMs: 800,
  },
};
```

## Extensibility

The app is domain-agnostic. EOS is the first "knowledge base" but the same system works for any domain — education (Harry Potter + statistics lessons), technical documentation, legal references, etc.

**What to keep configurable (not hardcoded):**

- **Knowledge base config** — a simple config object per domain:
  ```python
  # backend/config/knowledge_bases.py — default, overridden by saved config
  KNOWLEDGE_BASES = {
      "eos": {
          "name": "EOS Oracle",
          "dataset_name": "eos_knowledge",
          "system_prompt": "You are an EOS (Entrepreneurial Operating System) oracle...",
          "source_dir": "~/Documents/3 Resources/Books/EOS/",
      },
  }
  ACTIVE_KNOWLEDGE_BASE = "eos"
  ```
  The admin panel can edit `name` and `system_prompt` at runtime — saved to a local JSON config file so changes persist across restarts.
- **Chat persona / system prompt** — loaded from the active knowledge base config, not embedded in code
- **Graph node categories and colors** — derived from the graph data itself (entity types cognee extracts), not a fixed mapping. The neural theme colors cycle through a palette rather than being hardcoded to "concept=cyan, practice=purple"
- **App title and branding** — pulled from the active config ("EOS Oracle" vs "Harry Potter Tutor")

**What stays fixed (shared infrastructure):**
- The split-panel layout, graph rendering, chat mechanics, admin panel, context doc handling — all domain-independent
- The neural network visual theme
- The API structure and cognee integration layer

This means swapping domains is: add a new entry to the config, point it at a book folder, and restart. No code changes.

## Federated Knowledge Graphs

Support connecting two independent KGs during a chat session without merging or mutating either one.

**Concept:**
- Each knowledge base (e.g., "EOS Books", "Acme Corp Docs") is a separate cognee dataset with its own graph
- In the admin panel, the user can create multiple knowledge bases, each with its own documents, system prompt, and identity
- In the chat panel, a "Knowledge Bases" selector lets the user pick which KGs to query (one or more)
- When multiple KGs are selected, the backend runs `cognee.search()` against each dataset independently, merges the graph context, and feeds it all to the LLM
- The LLM draws cross-KG relationships in its response (e.g., "Your company's off-track Rock relates to EOS Chapter 8's guidance on...")
- Neither KG is modified — the connections exist only in the LLM's reasoning and the chat response

**Frontend:**
- Knowledge base selector (multi-select chips) in the chat panel header or alongside the context doc area
- Graph visualization shows nodes from both KGs simultaneously, color-coded by source KG
- AI-drawn cross-KG relationships could be shown as dashed edges in the visualization (stretch goal)

**Backend:**
- `POST /api/chat` accepts `knowledge_bases: string[]` (dataset names to query)
- Backend queries each dataset separately via cognee, aggregates results
- System prompts from each active KB are combined or the primary KB's prompt is used with context from secondary KBs

**Admin:**
- Support creating/managing multiple knowledge bases (each is a named cognee dataset with its own config)
- Each KB has: name, system prompt, document list, independent graph

**Implementation note:** This builds on cognee's existing dataset isolation. Each `dataset_name` in cognee already produces an isolated graph. We just query multiple datasets and merge results at the prompt layer.

## v1.1: Analytics & Stats Dashboard

Track ingestion, query, and cost metrics across the app. Persisted to a local SQLite database (`eos-oracle/backend/stats.db`) for simplicity.

### 1. Per-Ingestion Stats

Captured when a document is ingested via admin upload or `ingest_eos.py`:

| Metric | Source |
|--------|--------|
| Document name | Upload filename |
| Dataset/KB name | Target dataset |
| Nodes created | Count graph nodes after cognify minus before |
| Edges created | Count graph edges after cognify minus before |
| Ingestion duration | Wall clock time for add + cognify |
| Timestamp | When ingestion completed |
| Token usage (ingestion) | Tokens consumed by LLM during cognify (entity extraction) |

Stored per-document. Displayed in the admin document table as additional columns.

### 2. Aggregate Dashboard

Visible in the admin panel as a stats card section at the top:

- **Total nodes** / **Total edges** across all KBs (or per selected KB)
- **Total documents** ingested
- **Avg nodes per document**
- **Last cognify timestamp**
- **Total tokens consumed** (ingestion + queries, broken down)
- **Total queries** asked

### 3. Per-Query Stats

Captured on every chat request:

| Metric | Source |
|--------|--------|
| Query text | User's question |
| KBs queried | Which datasets were searched |
| Context docs attached | Count + names of ephemeral docs |
| Nodes traversed | From traversal stats |
| Edges traversed | From traversal stats |
| Response length | Character/token count of LLM response |
| Token usage (prompt + completion) | From LLM client response metadata |
| Model used | Current LLM_MODEL from config |
| Latency | Wall clock time for full chat flow |
| Timestamp | When query completed |
| Referenced nodes | Node IDs extracted from response |

This enables comparing model performance: switch from gpt-4o-mini to claude-3.5-sonnet, run the same queries, compare token costs and response quality.

### 4. Most-Referenced Nodes

Derived from per-query stats — rank nodes by how often they appear in `referenced_nodes` across all queries. Shows which EOS concepts are most frequently surfaced. Displayed as a "Hot Concepts" leaderboard in admin.

### 5. Frontend Placement

- **Admin panel**: full stats dashboard with tables, charts, and filters
- **Main view**: small stats bar under the graph showing "N nodes · M edges · Q queries today"
- **Chat responses**: already show traversal stats; add token usage per response as a collapsible detail

### 6. Backend Changes

- New SQLite database: `eos-oracle/backend/stats.db` (via aiosqlite, already a cognee dependency)
- New service: `eos-oracle/backend/services/stats_service.py` — record/query stats
- New router: `eos-oracle/backend/routers/stats.py` — `GET /api/stats/aggregate`, `GET /api/stats/queries`, `GET /api/stats/documents`, `GET /api/stats/hot-concepts`
- Modify `chat_service.py` — capture token usage from LLM response, record query stats
- Modify `documents.py` router — capture before/after node counts, record ingestion stats
- Token tracking: intercept LLM client response to extract `usage.prompt_tokens` and `usage.completion_tokens` (litellm/openai responses include this)

### 7. Token Usage Tracking

The cognee LLM gateway uses litellm under the hood. LLM responses include a `usage` object:
```python
# After LLM call, extract:
response.usage.prompt_tokens
response.usage.completion_tokens
response.usage.total_tokens
```

For cognify operations, token usage may need to be aggregated across multiple LLM calls (one per chunk). The stats service should accept incremental token additions per operation.

## Non-Goals

- Multi-user auth or tenant isolation (single-user PoC)
- Persistent chat history (session-only)
- Company data ingestion into the KG (books only for this PoC)
- Mobile responsiveness (laptop demo)
- Deployment/hosting (runs locally)
- AI-drawn cross-KG dashed edges in the graph visualization (stretch goal, not in initial build)

## Open Questions

None — all design decisions resolved through brainstorming.
