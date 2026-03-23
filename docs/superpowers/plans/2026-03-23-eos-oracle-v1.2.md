# EOS Oracle v1.2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a "My Brains" KB management page and a stats dashboard tracking per-query token usage, cost, and latency.

**Architecture:** Stats backend uses a local SQLite database (`stats.db`) via aiosqlite with a service layer and FastAPI router. The Brains page is a new Next.js route that reads KB snapshots from the stats DB. Chat responses gain token/latency metadata recorded on each query.

**Tech Stack:** Python/FastAPI/aiosqlite (backend), Next.js/React/TypeScript/Tailwind (frontend)

**Spec:** `docs/superpowers/specs/2026-03-23-eos-oracle-v1.2-design.md`

**Important context:**
- Backend runs from `eos-oracle/backend/`, started with `uv run python -m uvicorn main:app --reload --port 8080`
- Frontend runs from `eos-oracle/frontend/`, started with `npm run dev` (port 3001)
- Frontend proxies all `/api/*` requests to backend via Next.js rewrites in `next.config.ts` — no CORS issues for new endpoints
- POST requests to `/api/chat` use a Next.js API route handler at `src/app/api/chat/route.ts` because Next.js rewrites don't reliably proxy POSTs
- The existing `page.tsx` is a client component (`"use client"`)
- AGENTS.md warns this Next.js version may have breaking changes — check `node_modules/next/dist/docs/` if something doesn't work as expected
- All backend imports are relative (no package structure) — e.g., `from services.chat_service import chat_completion`

---

### Task 1: Stats Service — Database and Core Functions

**Files:**
- Create: `eos-oracle/backend/services/stats_service.py`

- [ ] **Step 1: Create `stats_service.py` with DB init and `record_query`**

```python
# eos-oracle/backend/services/stats_service.py
import json
import os
import aiosqlite
from datetime import datetime, timezone
from pathlib import Path

DB_PATH = Path(__file__).parent.parent / "stats.db"

MODEL_COSTS_PER_1K = {
    "gpt-4o-mini": {"prompt": 0.00015, "completion": 0.0006},
    "gpt-4o": {"prompt": 0.0025, "completion": 0.01},
    "openai/gpt-4o-mini": {"prompt": 0.00015, "completion": 0.0006},
    "openai/gpt-4o": {"prompt": 0.0025, "completion": 0.01},
}


async def init_db():
    """Create stats tables if they don't exist. Call on app startup."""
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("""
            CREATE TABLE IF NOT EXISTS query_stats (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                query_text TEXT NOT NULL,
                datasets_queried TEXT NOT NULL DEFAULT '[]',
                context_doc_count INTEGER NOT NULL DEFAULT 0,
                referenced_node_ids TEXT NOT NULL DEFAULT '[]',
                prompt_tokens INTEGER NOT NULL DEFAULT 0,
                completion_tokens INTEGER NOT NULL DEFAULT 0,
                model TEXT NOT NULL DEFAULT '',
                latency_ms INTEGER NOT NULL DEFAULT 0,
                timestamp TEXT NOT NULL
            )
        """)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS kb_snapshots (
                dataset_name TEXT PRIMARY KEY,
                display_name TEXT NOT NULL DEFAULT '',
                node_count INTEGER NOT NULL DEFAULT 0,
                edge_count INTEGER NOT NULL DEFAULT 0,
                doc_count INTEGER NOT NULL DEFAULT 0,
                last_cognify TEXT,
                updated_at TEXT NOT NULL
            )
        """)
        await db.commit()


async def record_query(
    query_text: str,
    datasets: list[str],
    context_doc_count: int,
    referenced_node_ids: list[str],
    prompt_tokens: int,
    completion_tokens: int,
    model: str,
    latency_ms: int,
) -> None:
    """Record a chat query's stats."""
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            """INSERT INTO query_stats
               (query_text, datasets_queried, context_doc_count, referenced_node_ids,
                prompt_tokens, completion_tokens, model, latency_ms, timestamp)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                query_text,
                json.dumps(datasets),
                context_doc_count,
                json.dumps(referenced_node_ids),
                prompt_tokens,
                completion_tokens,
                model,
                latency_ms,
                datetime.now(timezone.utc).isoformat(),
            ),
        )
        await db.commit()


async def get_aggregate_stats() -> dict:
    """Return summary stats for the admin dashboard."""
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        row = await db.execute_fetchall(
            """SELECT
                 COUNT(*) as total_queries,
                 COALESCE(SUM(prompt_tokens), 0) as total_prompt_tokens,
                 COALESCE(SUM(completion_tokens), 0) as total_completion_tokens,
                 COALESCE(SUM(prompt_tokens + completion_tokens), 0) as total_tokens,
                 COALESCE(AVG(latency_ms), 0) as avg_latency_ms
               FROM query_stats"""
        )
        r = row[0]
        total_prompt = r[1]
        total_completion = r[2]

        # Estimate cost across all queries
        # For simplicity, use per-row cost calculation
        cost_rows = await db.execute_fetchall(
            "SELECT model, prompt_tokens, completion_tokens FROM query_stats"
        )
        estimated_cost = 0.0
        for cr in cost_rows:
            model_key = cr[0]
            rates = MODEL_COSTS_PER_1K.get(model_key)
            if rates:
                estimated_cost += (cr[1] / 1000 * rates["prompt"]) + (
                    cr[2] / 1000 * rates["completion"]
                )

        return {
            "total_queries": r[0],
            "total_prompt_tokens": total_prompt,
            "total_completion_tokens": total_completion,
            "total_tokens": r[3],
            "estimated_cost": round(estimated_cost, 4),
            "avg_latency_ms": round(r[4]),
        }


async def get_query_history(limit: int = 50) -> list[dict]:
    """Return recent query stats for the admin table."""
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        rows = await db.execute_fetchall(
            """SELECT id, query_text, datasets_queried, context_doc_count,
                      prompt_tokens, completion_tokens, model, latency_ms, timestamp
               FROM query_stats ORDER BY id DESC LIMIT ?""",
            (limit,),
        )
        return [
            {
                "id": r[0],
                "query_text": r[1],
                "datasets_queried": json.loads(r[2]),
                "context_doc_count": r[3],
                "prompt_tokens": r[4],
                "completion_tokens": r[5],
                "model": r[6],
                "latency_ms": r[7],
                "timestamp": r[8],
            }
            for r in rows
        ]
```

- [ ] **Step 2: Verify the module imports correctly**

Run from `eos-oracle/backend/`:
```bash
uv run python -c "import services.stats_service; print('OK')"
```
Expected: `OK`

- [ ] **Step 3: Commit**

```bash
git add eos-oracle/backend/services/stats_service.py
git commit -m "feat(eos-oracle): add stats service with query tracking and aggregation"
```

---

### Task 2: Stats Service — KB Snapshots

**Files:**
- Modify: `eos-oracle/backend/services/stats_service.py`

- [ ] **Step 1: Add KB snapshot functions to `stats_service.py`**

Append these functions to `stats_service.py`:

```python
async def refresh_kb_snapshots() -> list[dict]:
    """Refresh KB snapshots from cognee's graph engine and config.

    Sets display_name from KB config on first insert.
    Does not overwrite existing display_name on refresh.
    """
    from services.cognee_service import get_graph_data, list_datasets
    from config import load_config

    datasets = await list_datasets()
    config = load_config()
    snapshots = []

    from cognee.modules.users.methods import get_default_user
    from cognee.context_global_variables import set_database_global_context_variables
    from cognee.infrastructure.databases.graph import get_graph_engine
    from uuid import UUID
    import cognee

    user = await get_default_user()

    async with aiosqlite.connect(DB_PATH) as db:
        for ds in datasets:
            dataset_name = ds["name"]

            # Get node/edge counts from graph engine
            await set_database_global_context_variables(UUID(ds["id"]), user.id)
            graph_engine = await get_graph_engine()
            raw_nodes, raw_edges = await graph_engine.get_graph_data()
            node_count = len(raw_nodes)
            edge_count = len(raw_edges)

            # Get doc count from cognee dataset
            try:
                ds_obj = await cognee.datasets.get_dataset(UUID(ds["id"]))
                doc_count = len(ds_obj.data) if hasattr(ds_obj, "data") and ds_obj.data else 0
            except Exception:
                doc_count = 0

            # Get display name from config, fallback to dataset_name
            kb_config = config.get("knowledge_bases", {}).get(dataset_name, {})
            default_display_name = kb_config.get("name", dataset_name)

            now = datetime.now(timezone.utc).isoformat()

            # Check if snapshot exists
            existing = await db.execute_fetchall(
                "SELECT display_name, last_cognify FROM kb_snapshots WHERE dataset_name = ?",
                (dataset_name,),
            )
            if existing:
                # Update counts but preserve display_name and last_cognify
                display_name = existing[0][0]
                last_cognify = existing[0][1]
                await db.execute(
                    """UPDATE kb_snapshots
                       SET node_count = ?, edge_count = ?, doc_count = ?, updated_at = ?
                       WHERE dataset_name = ?""",
                    (node_count, edge_count, doc_count, now, dataset_name),
                )
            else:
                # Insert new snapshot — set last_cognify to now if graph has data
                display_name = default_display_name
                last_cognify = now if node_count > 0 else None
                await db.execute(
                    """INSERT INTO kb_snapshots
                       (dataset_name, display_name, node_count, edge_count, doc_count,
                        last_cognify, updated_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?)""",
                    (dataset_name, display_name, node_count, edge_count, doc_count,
                     last_cognify, now),
                )

            snapshots.append({
                "dataset_name": dataset_name,
                "display_name": display_name,
                "node_count": node_count,
                "edge_count": edge_count,
                "doc_count": doc_count,
                "last_cognify": last_cognify,
                "updated_at": now,
            })

        await db.commit()

    return snapshots


async def get_all_kb_snapshots() -> list[dict]:
    """Return all KB snapshots."""
    async with aiosqlite.connect(DB_PATH) as db:
        rows = await db.execute_fetchall(
            """SELECT dataset_name, display_name, node_count, edge_count,
                      doc_count, last_cognify, updated_at
               FROM kb_snapshots ORDER BY display_name"""
        )
        return [
            {
                "dataset_name": r[0],
                "display_name": r[1],
                "node_count": r[2],
                "edge_count": r[3],
                "doc_count": r[4],
                "last_cognify": r[5],
                "updated_at": r[6],
            }
            for r in rows
        ]


async def get_kb_snapshot(dataset_name: str) -> dict | None:
    """Return a single KB snapshot."""
    async with aiosqlite.connect(DB_PATH) as db:
        rows = await db.execute_fetchall(
            """SELECT dataset_name, display_name, node_count, edge_count,
                      doc_count, last_cognify, updated_at
               FROM kb_snapshots WHERE dataset_name = ?""",
            (dataset_name,),
        )
        if not rows:
            return None
        r = rows[0]
        return {
            "dataset_name": r[0],
            "display_name": r[1],
            "node_count": r[2],
            "edge_count": r[3],
            "doc_count": r[4],
            "last_cognify": r[5],
            "updated_at": r[6],
        }


async def rename_kb(dataset_name: str, display_name: str) -> bool:
    """Rename a KB's display name. Returns True if found and updated."""
    async with aiosqlite.connect(DB_PATH) as db:
        cursor = await db.execute(
            "UPDATE kb_snapshots SET display_name = ? WHERE dataset_name = ?",
            (display_name, dataset_name),
        )
        await db.commit()
        return cursor.rowcount > 0


async def update_last_cognify(dataset_name: str) -> None:
    """Set last_cognify to now for a dataset. Call after cognify completes."""
    async with aiosqlite.connect(DB_PATH) as db:
        now = datetime.now(timezone.utc).isoformat()
        await db.execute(
            "UPDATE kb_snapshots SET last_cognify = ? WHERE dataset_name = ?",
            (now, dataset_name),
        )
        await db.commit()
```

- [ ] **Step 2: Verify import still works**

```bash
cd eos-oracle/backend && uv run python -c "from services.stats_service import refresh_kb_snapshots, rename_kb; print('OK')"
```
Expected: `OK`

- [ ] **Step 3: Commit**

```bash
git add eos-oracle/backend/services/stats_service.py
git commit -m "feat(eos-oracle): add KB snapshot refresh and rename to stats service"
```

---

### Task 3: Stats Router

**Files:**
- Create: `eos-oracle/backend/routers/stats.py`
- Modify: `eos-oracle/backend/main.py`

- [ ] **Step 1: Create stats router**

```python
# eos-oracle/backend/routers/stats.py
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from services.stats_service import (
    get_aggregate_stats,
    get_query_history,
    get_all_kb_snapshots,
    get_kb_snapshot,
    refresh_kb_snapshots,
    rename_kb,
)

router = APIRouter(prefix="/api/stats", tags=["stats"])


class RenameRequest(BaseModel):
    display_name: str


@router.get("/aggregate")
async def aggregate():
    """Summary stats for admin dashboard."""
    return await get_aggregate_stats()


@router.get("/queries")
async def queries():
    """Recent query history for admin table."""
    data = await get_query_history()
    return {"queries": data}


@router.get("/kb")
async def all_kb_snapshots():
    """All KB snapshots for Brains page."""
    data = await get_all_kb_snapshots()
    return {"snapshots": data}


@router.get("/kb/{name}")
async def kb_snapshot(name: str):
    """Single KB snapshot."""
    data = await get_kb_snapshot(name)
    if data is None:
        raise HTTPException(status_code=404, detail="KB not found")
    return data


@router.post("/kb/refresh")
async def refresh():
    """Refresh all KB snapshots from cognee."""
    data = await refresh_kb_snapshots()
    return {"snapshots": data}


@router.put("/kb/{name}/rename")
async def rename(name: str, body: RenameRequest):
    """Rename a KB's display name."""
    success = await rename_kb(name, body.display_name)
    if not success:
        raise HTTPException(status_code=404, detail="KB not found")
    return {"status": "renamed", "dataset_name": name, "display_name": body.display_name}
```

- [ ] **Step 2: Register stats router and init DB in `main.py`**

In `eos-oracle/backend/main.py`:

Add to the imports at the top:
```python
from routers import graph, chat, documents, config_router, knowledge_bases, context, stats
```
(Add `stats` to the existing import line.)

Add after the last `app.include_router(...)` line:
```python
app.include_router(stats.router)
```

Add a lifespan context manager. Replace `app = FastAPI(title="EOS Oracle API")` with:
```python
from contextlib import asynccontextmanager

@asynccontextmanager
async def lifespan(app_instance):
    from services.stats_service import init_db
    await init_db()
    yield

app = FastAPI(title="EOS Oracle API", lifespan=lifespan)
```

- [ ] **Step 3: Verify the backend starts without errors**

```bash
cd eos-oracle/backend && uv run python -c "from main import app; print('App created OK')"
```
Expected: `App created OK`

- [ ] **Step 4: Commit**

```bash
git add eos-oracle/backend/routers/stats.py eos-oracle/backend/main.py
git commit -m "feat(eos-oracle): add stats router with aggregate, query history, and KB endpoints"
```

---

### Task 4: Chat Service — Token and Latency Tracking

**Files:**
- Modify: `eos-oracle/backend/services/chat_service.py`
- Modify: `eos-oracle/backend/models.py`
- Modify: `eos-oracle/backend/routers/chat.py`

- [ ] **Step 1: Update `ChatResponse` model in `models.py`**

Add four optional fields to the `ChatResponse` class:

```python
class ChatResponse(BaseModel):
    response: str
    referenced_nodes: list[str] = []
    traversal_stats: TraversalStats = TraversalStats()
    prompt_tokens: int = 0
    completion_tokens: int = 0
    model: str = ""
    latency_ms: int = 0
```

- [ ] **Step 2: Update `chat_service.py` to capture timing and record stats**

Replace the full `chat_completion` function in `eos-oracle/backend/services/chat_service.py`:

```python
# eos-oracle/backend/services/chat_service.py
import os
import re
import time
import cognee
from cognee import SearchType
from services.cognee_service import get_graph_data


async def chat_completion(
    question: str,
    dataset_names: list[str],
    system_prompt: str,
    context_docs: list[dict] | None = None,
) -> dict:
    """Full chat flow: search KG with LLM completion, extract node refs.

    Uses cognee's GRAPH_COMPLETION which handles both graph traversal
    AND LLM completion in one call. We pass the system prompt and
    ephemeral context docs via the system_prompt parameter.

    Captures timing and token usage for stats tracking.
    """
    start_time = time.perf_counter()

    # 1. Build system prompt with ephemeral context docs
    full_system_prompt = (
        f"{system_prompt}\n\n"
        "When you reference a concept from the knowledge graph, wrap it in "
        "double brackets like [[Concept Name]] so the system can highlight "
        "it in the graph visualization."
    )

    if context_docs:
        doc_parts = [
            f"[Context Document: {doc['name']}]\n{doc['content']}"
            for doc in context_docs
        ]
        full_system_prompt += (
            "\n\nThe user has provided these documents as additional context. "
            "Use them to inform your response but they are NOT part of the "
            "permanent knowledge graph:\n\n" + "\n\n---\n\n".join(doc_parts)
        )

    # 2. Search with GRAPH_COMPLETION — cognee handles graph traversal + LLM
    all_results = []
    for ds in dataset_names:
        results = await cognee.search(
            query_text=question,
            query_type=SearchType.GRAPH_COMPLETION,
            datasets=ds,
            system_prompt=full_system_prompt,
        )
        all_results.extend(results)

    # 3. Extract response text from results
    response_text = ""
    prompt_tokens = 0
    completion_tokens = 0

    for r in all_results:
        if isinstance(r, dict):
            sr = r.get("search_result", r)
            # Try to extract token usage from result metadata
            if "usage" in r:
                usage = r["usage"]
                prompt_tokens += usage.get("prompt_tokens", 0)
                completion_tokens += usage.get("completion_tokens", 0)
        elif hasattr(r, "search_result"):
            sr = r.search_result
            if hasattr(r, "usage"):
                prompt_tokens += getattr(r.usage, "prompt_tokens", 0)
                completion_tokens += getattr(r.usage, "completion_tokens", 0)
        else:
            sr = r

        if isinstance(sr, list):
            response_text += "\n".join(str(item) for item in sr)
        else:
            response_text += str(sr)

    if not response_text:
        response_text = "No results found in the knowledge graph."

    # 4. Extract [[referenced nodes]] from the response
    bracketed = re.findall(r"\[\[(.+?)\]\]", response_text)

    # 5. Match referenced names to actual node IDs
    graph_data = await get_graph_data()
    node_name_to_id = {n["name"].lower(): n["id"] for n in graph_data["nodes"]}
    referenced_node_ids = []
    seen_ids = set()

    # Exact bracket matches
    for ref in bracketed:
        node_id = node_name_to_id.get(ref.lower())
        if node_id and node_id not in seen_ids:
            referenced_node_ids.append(node_id)
            seen_ids.add(node_id)

    # Fuzzy: find node names mentioned in the response text (min 4 chars)
    response_lower = response_text.lower()
    for name, node_id in node_name_to_id.items():
        if len(name) >= 4 and node_id not in seen_ids and name in response_lower:
            referenced_node_ids.append(node_id)
            seen_ids.add(node_id)

    # Cap at 15 most relevant nodes
    referenced_node_ids = referenced_node_ids[:15]

    # 6. Clean the brackets from display text
    clean_response = re.sub(r"\[\[(.+?)\]\]", r"\1", response_text)

    # 7. Calculate latency
    latency_ms = round((time.perf_counter() - start_time) * 1000)
    model = os.environ.get("LLM_MODEL", "unknown")

    # 8. Record stats (fire and forget — don't block response on stats write)
    try:
        from services.stats_service import record_query
        await record_query(
            query_text=question,
            datasets=dataset_names,
            context_doc_count=len(context_docs) if context_docs else 0,
            referenced_node_ids=referenced_node_ids,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            model=model,
            latency_ms=latency_ms,
        )
    except Exception as e:
        print(f"[STATS] Failed to record query stats: {e}")

    return {
        "response": clean_response,
        "referenced_nodes": referenced_node_ids,
        "traversal_stats": {
            "hops": len(all_results),
            "nodes": len(set(referenced_node_ids)),
            "edges": 0,
        },
        "prompt_tokens": prompt_tokens,
        "completion_tokens": completion_tokens,
        "model": model,
        "latency_ms": latency_ms,
    }
```

- [ ] **Step 3: Update chat router to pass new fields through**

In `eos-oracle/backend/routers/chat.py`, update the `ChatResponse` construction in the success path:

```python
        return ChatResponse(
            response=result["response"],
            referenced_nodes=result["referenced_nodes"],
            traversal_stats=TraversalStats(**result["traversal_stats"]),
            prompt_tokens=result.get("prompt_tokens", 0),
            completion_tokens=result.get("completion_tokens", 0),
            model=result.get("model", ""),
            latency_ms=result.get("latency_ms", 0),
        )
```

- [ ] **Step 4: Verify backend still starts**

```bash
cd eos-oracle/backend && uv run python -c "from main import app; print('OK')"
```

- [ ] **Step 5: Commit**

```bash
git add eos-oracle/backend/services/chat_service.py eos-oracle/backend/models.py eos-oracle/backend/routers/chat.py
git commit -m "feat(eos-oracle): capture token usage and latency per chat query"
```

---

### Task 5: Frontend — Types and API Client Updates

**Files:**
- Modify: `eos-oracle/frontend/src/lib/types.ts`
- Modify: `eos-oracle/frontend/src/lib/api.ts`

- [ ] **Step 1: Add token fields to `ChatMessage` in `types.ts`**

Add these optional fields to the `ChatMessage` interface after `traversal_stats`:

```typescript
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
```

Add new interfaces at the end of the file:

```typescript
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
```

- [ ] **Step 2: Add stats endpoints to `api.ts`**

Add these methods to the `api` object in `eos-oracle/frontend/src/lib/api.ts`:

```typescript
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
```

Also update the existing `api.chat()` return type to include the new fields. Change:
```typescript
  chat: (question: string, contextDocs: any[], knowledgeBases: string[]) =>
    fetchJSON<{ response: string; referenced_nodes: string[]; traversal_stats: any }>(
```
To:
```typescript
  chat: (question: string, contextDocs: any[], knowledgeBases: string[]) =>
    fetchJSON<{ response: string; referenced_nodes: string[]; traversal_stats: any; prompt_tokens?: number; completion_tokens?: number; model?: string; latency_ms?: number }>(
```

Add the import types at the top of `api.ts`:

```typescript
import type { AggregateStats, QueryHistoryItem, KBSnapshot } from "./types";
```

- [ ] **Step 3: Update `useChat.ts` to pass token fields to ChatMessage**

In `eos-oracle/frontend/src/hooks/useChat.ts`, update the `assistantMsg` construction in `sendMessage`:

```typescript
        const assistantMsg: ChatMessage = {
          id: crypto.randomUUID(),
          role: "assistant",
          content: result.response,
          referenced_nodes: result.referenced_nodes,
          traversal_stats: result.traversal_stats,
          prompt_tokens: result.prompt_tokens,
          completion_tokens: result.completion_tokens,
          model: result.model,
          latency_ms: result.latency_ms,
        };
```

- [ ] **Step 4: Verify frontend compiles**

```bash
cd eos-oracle/frontend && npx next build 2>&1 | head -20
```
Expected: No TypeScript errors (build may warn about other things but types should pass).

- [ ] **Step 5: Commit**

```bash
git add eos-oracle/frontend/src/lib/types.ts eos-oracle/frontend/src/lib/api.ts eos-oracle/frontend/src/hooks/useChat.ts
git commit -m "feat(eos-oracle): add stats types and API client methods"
```

---

### Task 6: Chat UI — Token Stats Line

**Files:**
- Modify: `eos-oracle/frontend/src/components/ChatMessage.tsx`

- [ ] **Step 1: Add token stats line below traversal stats**

Update `ChatMessage.tsx` to show token/latency info after the traversal stats:

```tsx
import type { ChatMessage as MessageType } from "@/lib/types";
import TraversalStats from "./TraversalStats";

function formatTokens(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
}

export default function ChatMessage({ message }: { message: MessageType }) {
  if (message.role === "user") {
    return (
      <div className="flex justify-start">
        <div className="max-w-[85%] px-4 py-3 bg-[#1e293b] rounded-xl text-[#e2e8f0] text-sm">
          {message.content}
        </div>
      </div>
    );
  }

  const hasTokenStats =
    message.prompt_tokens !== undefined && message.prompt_tokens > 0;

  return (
    <div className="flex justify-start">
      <div className="max-w-[95%] space-y-2">
        <div className="px-4 py-3 bg-[#0a0a1a] border border-[#1e293b] rounded-xl">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-2.5 h-2.5 rounded-full bg-[#22d3ee]/60" />
            <span className="text-sm font-semibold text-[#e2e8f0]">
              Oracle
            </span>
          </div>
          <div className="text-sm text-[#cbd5e1] whitespace-pre-wrap leading-relaxed">
            {message.content}
          </div>
        </div>
        {message.traversal_stats && (
          <TraversalStats stats={message.traversal_stats} />
        )}
        {hasTokenStats && (
          <div className="px-3 py-1.5 text-xs text-[#64748b]">
            ⚡ {formatTokens((message.prompt_tokens || 0) + (message.completion_tokens || 0))} tokens
            ({formatTokens(message.prompt_tokens || 0)} prompt + {formatTokens(message.completion_tokens || 0)} completion)
            {message.model ? ` · ${message.model}` : ""}
            {message.latency_ms ? ` · ${(message.latency_ms / 1000).toFixed(1)}s` : ""}
          </div>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verify it compiles**

```bash
cd eos-oracle/frontend && npx tsc --noEmit 2>&1 | head -20
```

- [ ] **Step 3: Commit**

```bash
git add eos-oracle/frontend/src/components/ChatMessage.tsx
git commit -m "feat(eos-oracle): show token usage and latency per chat response"
```

---

### Task 7: My Brains Page — BrainCard Component

**Files:**
- Create: `eos-oracle/frontend/src/components/BrainCard.tsx`

- [ ] **Step 1: Create BrainCard component**

```tsx
// eos-oracle/frontend/src/components/BrainCard.tsx
"use client";
import { useState, useRef } from "react";
import type { KBSnapshot } from "@/lib/types";

const PALETTE = ["#22d3ee", "#a78bfa", "#f59e0b", "#10b981", "#f472b6"];

interface BrainCardProps {
  snapshot: KBSnapshot;
  index: number;
  selected: boolean;
  onToggle: () => void;
  onRename: (newName: string) => void;
}

export default function BrainCard({
  snapshot,
  index,
  selected,
  onToggle,
  onRename,
}: BrainCardProps) {
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState(snapshot.display_name);
  const inputRef = useRef<HTMLInputElement>(null);
  const color = PALETTE[index % PALETTE.length];

  const handleDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setEditing(true);
    setEditValue(snapshot.display_name);
    setTimeout(() => inputRef.current?.select(), 0);
  };

  const handleRenameSubmit = () => {
    setEditing(false);
    const trimmed = editValue.trim();
    if (trimmed && trimmed !== snapshot.display_name) {
      onRename(trimmed);
    } else {
      setEditValue(snapshot.display_name);
    }
  };

  const lastBuilt = snapshot.last_cognify
    ? new Date(snapshot.last_cognify).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "Never";

  return (
    <div
      onClick={onToggle}
      className="relative cursor-pointer rounded-xl p-5 transition-all"
      style={{
        background: "#1e293b",
        border: `2px solid ${selected ? color : "#334155"}`,
      }}
    >
      {/* Selection checkbox */}
      <div
        className="absolute top-3 right-3 w-5 h-5 rounded flex items-center justify-center"
        style={{
          background: selected ? color : "transparent",
          border: selected ? "none" : "2px solid #475569",
        }}
      >
        {selected && (
          <span className="text-[#0a0a1a] text-xs font-bold">✓</span>
        )}
      </div>

      {/* Brain icon */}
      <div className="text-3xl mb-2" style={{ color }}>
        ⬡
      </div>

      {/* Display name (double-click to edit) */}
      {editing ? (
        <input
          ref={inputRef}
          value={editValue}
          onChange={(e) => setEditValue(e.target.value)}
          onBlur={handleRenameSubmit}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleRenameSubmit();
            if (e.key === "Escape") {
              setEditing(false);
              setEditValue(snapshot.display_name);
            }
          }}
          onClick={(e) => e.stopPropagation()}
          className="bg-[#0f172a] border border-[#475569] rounded px-2 py-1 text-[#e2e8f0] text-base font-semibold w-full outline-none focus:border-[#22d3ee]"
          autoFocus
        />
      ) : (
        <div
          onDoubleClick={handleDoubleClick}
          className="text-[#e2e8f0] text-base font-semibold"
        >
          {snapshot.display_name}
        </div>
      )}

      <div className="text-[#64748b] text-xs mt-1">{snapshot.dataset_name}</div>

      {/* Stats row */}
      <div className="flex gap-4 mt-4 pt-3 border-t border-[#334155]">
        <div className="text-center">
          <div className="text-[#22d3ee] text-lg font-semibold">
            {snapshot.node_count.toLocaleString()}
          </div>
          <div className="text-[#64748b] text-[11px]">nodes</div>
        </div>
        <div className="text-center">
          <div className="text-[#a78bfa] text-lg font-semibold">
            {snapshot.edge_count.toLocaleString()}
          </div>
          <div className="text-[#64748b] text-[11px]">edges</div>
        </div>
        <div className="text-center">
          <div className="text-[#f59e0b] text-lg font-semibold">
            {snapshot.doc_count}
          </div>
          <div className="text-[#64748b] text-[11px]">docs</div>
        </div>
      </div>

      <div className="text-[#475569] text-[11px] mt-3">
        Last built: {lastBuilt}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verify it compiles**

```bash
cd eos-oracle/frontend && npx tsc --noEmit 2>&1 | head -10
```

- [ ] **Step 3: Commit**

```bash
git add eos-oracle/frontend/src/components/BrainCard.tsx
git commit -m "feat(eos-oracle): add BrainCard component with selection and inline rename"
```

---

### Task 8: My Brains Page — Page Route

**Files:**
- Create: `eos-oracle/frontend/src/app/brains/page.tsx`

- [ ] **Step 1: Create the Brains page**

```tsx
// eos-oracle/frontend/src/app/brains/page.tsx
"use client";
import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import NavBar from "@/components/NavBar";
import BrainCard from "@/components/BrainCard";
import { api } from "@/lib/api";
import { useConfig } from "@/hooks/useConfig";
import type { KBSnapshot } from "@/lib/types";

export default function BrainsPage() {
  const router = useRouter();
  const { appTitle } = useConfig();
  const [snapshots, setSnapshots] = useState<KBSnapshot[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDataset, setNewDataset] = useState("");

  const loadSnapshots = useCallback(async () => {
    try {
      const data = await api.getKBSnapshots();
      setSnapshots(data.snapshots);
    } catch (e) {
      console.error("Failed to load KB snapshots:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Load cached snapshots immediately
    loadSnapshots();
    // Then refresh in background
    api.refreshKBSnapshots().then(() => loadSnapshots()).catch(console.error);
  }, [loadSnapshots]);

  const toggleSelect = (datasetName: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(datasetName)) {
        next.delete(datasetName);
      } else {
        next.add(datasetName);
      }
      return next;
    });
  };

  const handleRename = async (datasetName: string, newDisplayName: string) => {
    try {
      await api.renameKB(datasetName, newDisplayName);
      setSnapshots((prev) =>
        prev.map((s) =>
          s.dataset_name === datasetName
            ? { ...s, display_name: newDisplayName }
            : s
        )
      );
    } catch (e) {
      console.error("Failed to rename KB:", e);
      // Reload to revert
      loadSnapshots();
    }
  };

  const handleOpenSelected = () => {
    if (selected.size === 0) return;
    const kbs = Array.from(selected).join(",");
    router.push(`/?kbs=${kbs}`);
  };

  const handleCreate = async () => {
    if (!newName.trim() || !newDataset.trim()) return;
    try {
      await api.createKB({
        dataset_name: newDataset.trim(),
        name: newName.trim(),
        system_prompt: "You are a knowledgeable assistant.",
      });
      await api.refreshKBSnapshots();
      await loadSnapshots();
      setCreating(false);
      setNewName("");
      setNewDataset("");
      // Redirect to admin to upload docs
      router.push("/admin");
    } catch (e) {
      console.error("Failed to create KB:", e);
    }
  };

  return (
    <div className="flex flex-col h-screen bg-[#0a0a1a]">
      <NavBar title={appTitle} />
      <div className="flex-1 overflow-y-auto p-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl font-semibold text-[#e2e8f0]">My Brains</h1>
            <p className="text-sm text-[#64748b] mt-1">
              Select one or more knowledge graphs to explore
            </p>
          </div>
          <button
            onClick={handleOpenSelected}
            disabled={selected.size === 0}
            className="px-5 py-2 rounded-md text-sm font-semibold transition-all"
            style={{
              background: selected.size > 0 ? "#22d3ee" : "#334155",
              color: selected.size > 0 ? "#0a0a1a" : "#64748b",
              cursor: selected.size > 0 ? "pointer" : "not-allowed",
              opacity: selected.size > 0 ? 1 : 0.5,
            }}
          >
            Open Selected →
          </button>
        </div>

        {/* Card grid */}
        {loading ? (
          <div className="text-[#475569] text-center py-12">
            Loading brains...
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-4">
            {snapshots.map((snapshot, i) => (
              <BrainCard
                key={snapshot.dataset_name}
                snapshot={snapshot}
                index={i}
                selected={selected.has(snapshot.dataset_name)}
                onToggle={() => toggleSelect(snapshot.dataset_name)}
                onRename={(name) => handleRename(snapshot.dataset_name, name)}
              />
            ))}

            {/* Create new brain card */}
            {creating ? (
              <div className="rounded-xl p-5 border-2 border-dashed border-[#334155] bg-[#0f172a] space-y-3">
                <input
                  placeholder="Brain name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full bg-[#1e293b] border border-[#475569] rounded px-3 py-2 text-sm text-[#e2e8f0] outline-none focus:border-[#22d3ee]"
                  autoFocus
                />
                <input
                  placeholder="dataset_name (no spaces)"
                  value={newDataset}
                  onChange={(e) =>
                    setNewDataset(e.target.value.replace(/\s/g, "_").toLowerCase())
                  }
                  className="w-full bg-[#1e293b] border border-[#475569] rounded px-3 py-2 text-sm text-[#e2e8f0] outline-none focus:border-[#22d3ee]"
                />
                <div className="flex gap-2">
                  <button
                    onClick={handleCreate}
                    disabled={!newName.trim() || !newDataset.trim()}
                    className="px-4 py-1.5 bg-[#22d3ee] text-[#0a0a1a] rounded text-sm font-semibold disabled:opacity-40"
                  >
                    Create
                  </button>
                  <button
                    onClick={() => {
                      setCreating(false);
                      setNewName("");
                      setNewDataset("");
                    }}
                    className="px-4 py-1.5 text-[#94a3b8] text-sm hover:text-[#e2e8f0]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div
                onClick={() => setCreating(true)}
                className="rounded-xl p-5 border-2 border-dashed border-[#334155] bg-[#0f172a] flex flex-col items-center justify-center min-h-[180px] cursor-pointer hover:border-[#475569] transition-colors"
              >
                <div className="text-[#475569] text-3xl mb-2">+</div>
                <div className="text-[#64748b] text-sm">Create New Brain</div>
                <div className="text-[#475569] text-xs mt-1">
                  Upload docs to build a KG
                </div>
              </div>
            )}
          </div>
        )}

        <div className="text-[#475569] text-xs text-center mt-4">
          Double-click a brain name to rename it
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verify it compiles**

```bash
cd eos-oracle/frontend && npx tsc --noEmit 2>&1 | head -10
```

- [ ] **Step 3: Commit**

```bash
git add eos-oracle/frontend/src/app/brains/page.tsx
git commit -m "feat(eos-oracle): add My Brains page with card grid, selection, and creation"
```

---

### Task 9: NavBar — Add Brains Link

**Files:**
- Modify: `eos-oracle/frontend/src/components/NavBar.tsx`

- [ ] **Step 1: Add Brains link to NavBar**

Replace the full NavBar component:

```tsx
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
```

- [ ] **Step 2: Commit**

```bash
git add eos-oracle/frontend/src/components/NavBar.tsx
git commit -m "feat(eos-oracle): add Brains link to navigation bar"
```

---

### Task 10: Main Page — Read `kbs` Query Param

**Files:**
- Modify: `eos-oracle/frontend/src/app/page.tsx`
- Modify: `eos-oracle/frontend/src/components/ChatPanel.tsx`

- [ ] **Step 1: Read `kbs` query param in `page.tsx`**

Update `page.tsx` to read the `kbs` search param and pass it to ChatPanel. Add `useSearchParams` import and `Suspense` wrapper (required by Next.js for client components using `useSearchParams`):

```tsx
"use client";
import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import NavBar from "@/components/NavBar";
import Graph3D from "@/components/Graph3D";
import ChatPanel from "@/components/ChatPanel";
import { useGraphData } from "@/hooks/useGraphData";
import { useConfig } from "@/hooks/useConfig";

function HomeContent() {
  const searchParams = useSearchParams();
  const kbsParam = searchParams.get("kbs");
  const initialKBs = kbsParam ? kbsParam.split(",") : undefined;

  const { data, loading } = useGraphData();
  const { knowledgeBases, appTitle } = useConfig();
  const [focusedNodeIds, setFocusedNodeIds] = useState<string[]>([]);

  return (
    <div className="flex flex-col h-screen">
      <NavBar title={appTitle} />
      <div className="flex flex-1 overflow-hidden">
        <div className="w-[60%] h-full relative">
          {loading ? (
            <div className="flex items-center justify-center h-full text-[#475569]">
              Loading graph...
            </div>
          ) : (
            <Graph3D
              nodes={data.nodes}
              edges={data.edges}
              focusedNodeIds={focusedNodeIds}
              onNodeClick={(node) => setFocusedNodeIds([node.id])}
              onClearFocus={() => setFocusedNodeIds([])}
            />
          )}
        </div>
        <div className="w-px bg-[#1e293b]" />
        <div className="w-[40%] h-full">
          <ChatPanel
            knowledgeBases={knowledgeBases}
            onFocusNodes={setFocusedNodeIds}
            initialSelectedKBs={initialKBs}
          />
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center h-screen text-[#475569]">Loading...</div>}>
      <HomeContent />
    </Suspense>
  );
}
```

- [ ] **Step 2: Update ChatPanel to accept `initialSelectedKBs`**

Read `eos-oracle/frontend/src/components/ChatPanel.tsx` to understand the current props, then add `initialSelectedKBs?: string[]` to its props interface and pass it to the `useChat` hook or `KBSelector`.

The key change: in `ChatPanel.tsx`, add the prop and use it to initialize `selectedKBs` in the `useChat` hook. In `useChat.ts`, update `useState<string[]>([])` to accept an initial value parameter.

Update `useChat.ts` to accept initial KBs. Add `useEffect` import if not already present:

```typescript
export function useChat(initialKBs?: string[]) {
  const [selectedKBs, setSelectedKBs] = useState<string[]>(initialKBs || []);

  // Sync when initialKBs changes (e.g., client-side navigation from Brains page)
  useEffect(() => {
    if (initialKBs && initialKBs.length > 0) {
      setSelectedKBs(initialKBs);
    }
  }, [initialKBs?.join(",")]);
```

Add `useEffect` to the import line at the top of `useChat.ts`:
```typescript
import { useState, useCallback, useEffect } from "react";
```

Update `ChatPanel.tsx` — change the props destructuring to include `initialSelectedKBs` and pass it to `useChat`. The existing component uses inline typed props (not a named interface). Replace the function signature and useChat call:

Change:
```tsx
export default function ChatPanel({
  knowledgeBases,
  onFocusNodes,
}: {
  knowledgeBases: KnowledgeBase[];
  onFocusNodes: (nodeIds: string[]) => void;
}) {
  const {
    ...
  } = useChat();
```

To:
```tsx
export default function ChatPanel({
  knowledgeBases,
  onFocusNodes,
  initialSelectedKBs,
}: {
  knowledgeBases: KnowledgeBase[];
  onFocusNodes: (nodeIds: string[]) => void;
  initialSelectedKBs?: string[];
}) {
  const {
    messages,
    contextDocs,
    selectedKBs,
    setSelectedKBs,
    loading,
    sendMessage,
    addContextDoc,
    removeContextDoc,
  } = useChat(initialSelectedKBs);
```

The rest of the component stays the same.

- [ ] **Step 3: Verify compilation**

```bash
cd eos-oracle/frontend && npx tsc --noEmit 2>&1 | head -10
```

- [ ] **Step 4: Commit**

```bash
git add eos-oracle/frontend/src/app/page.tsx eos-oracle/frontend/src/components/ChatPanel.tsx eos-oracle/frontend/src/hooks/useChat.ts
git commit -m "feat(eos-oracle): read kbs query param from Brains page selection"
```

---

### Task 11: Admin Stats Dashboard — Components

**Files:**
- Create: `eos-oracle/frontend/src/components/StatsCards.tsx`
- Create: `eos-oracle/frontend/src/components/QueryHistory.tsx`
- Create: `eos-oracle/frontend/src/hooks/useStats.ts`

- [ ] **Step 1: Create `useStats` hook**

```tsx
// eos-oracle/frontend/src/hooks/useStats.ts
"use client";
import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api";
import type { AggregateStats, QueryHistoryItem } from "@/lib/types";

export function useStats() {
  const [aggregate, setAggregate] = useState<AggregateStats | null>(null);
  const [queries, setQueries] = useState<QueryHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [agg, hist] = await Promise.all([
        api.getAggregateStats(),
        api.getQueryHistory(),
      ]);
      setAggregate(agg);
      setQueries(hist.queries);
    } catch (e) {
      console.error("Failed to load stats:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { aggregate, queries, loading, refresh: load };
}
```

- [ ] **Step 2: Create `StatsCards` component**

```tsx
// eos-oracle/frontend/src/components/StatsCards.tsx
import type { AggregateStats } from "@/lib/types";

function formatTokens(n: number): string {
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
}

function formatCost(n: number): string {
  if (n === 0) return "$0.00";
  if (n < 0.01) return `~$${n.toFixed(4)}`;
  return `~$${n.toFixed(2)}`;
}

function formatLatency(ms: number): string {
  if (ms === 0) return "0s";
  return `${(ms / 1000).toFixed(1)}s`;
}

export default function StatsCards({ stats }: { stats: AggregateStats | null }) {
  if (!stats) {
    return (
      <div className="text-[#475569] text-sm">Unable to load stats</div>
    );
  }

  const cards = [
    { label: "Total Queries", value: String(stats.total_queries), color: "#22d3ee" },
    { label: "Tokens Used", value: formatTokens(stats.total_tokens), color: "#a78bfa" },
    {
      label: "Est. Cost",
      value: stats.estimated_cost >= 0 ? formatCost(stats.estimated_cost) : "N/A",
      color: "#10b981",
    },
    { label: "Avg Latency", value: formatLatency(stats.avg_latency_ms), color: "#f59e0b" },
  ];

  return (
    <div className="grid grid-cols-4 gap-4">
      {cards.map((card) => (
        <div
          key={card.label}
          className="bg-[#1e293b] rounded-lg p-4 border border-[#334155]"
        >
          <div className="text-2xl font-bold" style={{ color: card.color }}>
            {card.value}
          </div>
          <div className="text-xs text-[#64748b] mt-1">{card.label}</div>
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 3: Create `QueryHistory` component**

```tsx
// eos-oracle/frontend/src/components/QueryHistory.tsx
"use client";
import { useState } from "react";
import type { QueryHistoryItem } from "@/lib/types";

function timeAgo(timestamp: string): string {
  const diff = Date.now() - new Date(timestamp).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export default function QueryHistory({ queries }: { queries: QueryHistoryItem[] }) {
  const [expanded, setExpanded] = useState(true);

  return (
    <div>
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-2 text-sm text-[#94a3b8] hover:text-[#e2e8f0] transition-colors mb-3"
      >
        <span className="text-xs">{expanded ? "▼" : "▶"}</span>
        Query History ({queries.length})
      </button>

      {expanded && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[#64748b] text-xs border-b border-[#334155]">
                <th className="text-left py-2 pr-4">Time</th>
                <th className="text-left py-2 pr-4">Question</th>
                <th className="text-left py-2 pr-4">KBs</th>
                <th className="text-right py-2 pr-4">Tokens</th>
                <th className="text-right py-2 pr-4">Latency</th>
                <th className="text-left py-2">Model</th>
              </tr>
            </thead>
            <tbody>
              {queries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-4 text-center text-[#475569]">
                    No queries yet
                  </td>
                </tr>
              ) : (
                queries.map((q) => (
                  <tr
                    key={q.id}
                    className="border-b border-[#1e293b] text-[#cbd5e1]"
                  >
                    <td className="py-2 pr-4 text-[#64748b] text-xs whitespace-nowrap">
                      {timeAgo(q.timestamp)}
                    </td>
                    <td className="py-2 pr-4 max-w-[200px] truncate">
                      {q.query_text}
                    </td>
                    <td className="py-2 pr-4 text-xs text-[#94a3b8]">
                      {q.datasets_queried.join(", ")}
                    </td>
                    <td className="py-2 pr-4 text-right text-xs">
                      {q.prompt_tokens} + {q.completion_tokens}
                    </td>
                    <td className="py-2 pr-4 text-right text-xs">
                      {(q.latency_ms / 1000).toFixed(1)}s
                    </td>
                    <td className="py-2 text-xs text-[#64748b]">{q.model}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Verify all compile**

```bash
cd eos-oracle/frontend && npx tsc --noEmit 2>&1 | head -10
```

- [ ] **Step 5: Commit**

```bash
git add eos-oracle/frontend/src/hooks/useStats.ts eos-oracle/frontend/src/components/StatsCards.tsx eos-oracle/frontend/src/components/QueryHistory.tsx
git commit -m "feat(eos-oracle): add stats dashboard components and hook"
```

---

### Task 12: Admin Page — Add Stats Section

**Files:**
- Modify: `eos-oracle/frontend/src/app/admin/page.tsx`

- [ ] **Step 1: Add stats section to admin page**

Update `eos-oracle/frontend/src/app/admin/page.tsx` to import and render stats at the top:

Add imports:
```tsx
import StatsCards from "@/components/StatsCards";
import QueryHistory from "@/components/QueryHistory";
import { useStats } from "@/hooks/useStats";
```

Inside the component, add the hook call:
```tsx
const { aggregate, queries, loading: statsLoading } = useStats();
```

Add the stats section as the first `<section>` inside the right panel (before Configuration):

```tsx
<section>
  <h2 className="text-lg font-semibold text-[#e2e8f0] mb-4">
    Dashboard
  </h2>
  {statsLoading ? (
    <div className="text-[#475569] text-sm">Loading stats...</div>
  ) : (
    <div className="space-y-6">
      <StatsCards stats={aggregate} />
      <QueryHistory queries={queries} />
    </div>
  )}
</section>
```

- [ ] **Step 2: Verify compilation**

```bash
cd eos-oracle/frontend && npx tsc --noEmit 2>&1 | head -10
```

- [ ] **Step 3: Commit**

```bash
git add eos-oracle/frontend/src/app/admin/page.tsx
git commit -m "feat(eos-oracle): add stats dashboard to admin page"
```

---

### Task 13: Update Documents Router — Track last_cognify

**Files:**
- Modify: `eos-oracle/backend/routers/documents.py`

- [ ] **Step 1: Add `update_last_cognify` import to `documents.py`**

Add to the imports at the top of `eos-oracle/backend/routers/documents.py`:
```python
from services.stats_service import update_last_cognify
```

- [ ] **Step 2: Add `update_last_cognify` call after cognify in both endpoints**

In the `upload_document` endpoint, after `await run_cognify(dataset_name)` (line 23), add:
```python
    await update_last_cognify(dataset_name)
```

In the `rebuild` endpoint, change from:
```python
    return await run_cognify(dataset_name)
```
To:
```python
    result = await run_cognify(dataset_name)
    await update_last_cognify(dataset_name)
    return result
```

- [ ] **Step 3: Commit**

```bash
git add eos-oracle/backend/routers/documents.py
git commit -m "feat(eos-oracle): track last_cognify timestamp after rebuild"
```

---

### Task 14: Manual Smoke Test

- [ ] **Step 1: Start the backend**

```bash
cd eos-oracle/backend && uv run python -m uvicorn main:app --reload --port 8080
```

Verify: no startup errors, `stats.db` created.

- [ ] **Step 2: Start the frontend**

```bash
cd eos-oracle/frontend && npm run dev
```

- [ ] **Step 3: Test the Brains page**

Open `http://localhost:3001/brains`. Verify:
- Page loads without errors
- KB cards appear with node/edge counts
- Cards are selectable (click toggles checkbox)
- "Open Selected →" navigates to `/?kbs=...`
- Double-click name allows rename

- [ ] **Step 4: Test chat token tracking**

Open `http://localhost:3001` and send a chat message. Verify:
- Response shows token stats line: `⚡ X tokens (Y prompt + Z completion) · model · latency`
- (Tokens may show 0 if cognee doesn't expose usage — that's expected per spec)

- [ ] **Step 5: Test admin stats dashboard**

Open `http://localhost:3001/admin`. Verify:
- Stats cards row appears at top (Total Queries, Tokens Used, Est. Cost, Avg Latency)
- Query history table shows the query from Step 4
- Existing admin functionality (config, documents) still works

- [ ] **Step 6: Commit any fixes needed during smoke test**

```bash
git add -A
git commit -m "fix(eos-oracle): address smoke test issues"
```
