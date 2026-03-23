# EOS Oracle v1.2 — KB Management + Stats

## Summary

v1.2 adds two features to the EOS Oracle app:

1. **My Brains page** (`/brains`) — a visual card grid for managing knowledge graphs. Select one or more brains, then launch into the graph+chat view with those KBs active.
2. **Stats dashboard** — query-level token/cost/latency tracking persisted to SQLite. Displayed as summary cards + query history table in the admin panel, and per-response token counts in the chat.

## Decisions Made

- `/brains` is a **new top-level route**, separate from `/admin`. Admin stays as the "backend controls" page (documents, config, future user management/billing).
- **Token tracking is query-only** for v1.2. Ingestion token tracking (cognify LLM calls) deferred — requires hooking into cognee internals.
- **Hot Concepts leaderboard cut** from scope. Low value for a PoC. Trivial to add later since referenced node IDs are already stored per query.
- **No stats bar on the main graph view.** Stats live in admin dashboard + chat response metadata only.
- **Light mode / clay tones theme** noted as v2.0 future direction, not in v1.2 scope.

## 1. Stats Backend

### Database

New SQLite database: `eos-oracle/backend/stats.db` (via aiosqlite).

**Table: `query_stats`** — one row per chat request.

| Column | Type | Source |
|--------|------|--------|
| id | INTEGER PK | autoincrement |
| query_text | TEXT | user's question |
| datasets_queried | TEXT | JSON array of dataset names |
| context_doc_count | INTEGER | number of ephemeral docs attached |
| referenced_node_ids | TEXT | JSON array of node IDs from response |
| prompt_tokens | INTEGER | from LLM response usage metadata |
| completion_tokens | INTEGER | from LLM response usage metadata |
| model | TEXT | LLM_MODEL from env |
| latency_ms | INTEGER | wall clock time for full chat flow |
| timestamp | TEXT | ISO 8601 when query completed |

**Table: `kb_snapshots`** — refreshed on Brains page load or after cognify.

| Column | Type | Source |
|--------|------|--------|
| dataset_name | TEXT PK | cognee dataset name |
| display_name | TEXT | user-facing name (editable) |
| node_count | INTEGER | from graph engine |
| edge_count | INTEGER | from graph engine |
| doc_count | INTEGER | from document list |
| last_cognify | TEXT | ISO 8601, last rebuild time |
| updated_at | TEXT | ISO 8601, when snapshot was taken |

### Service: `stats_service.py`

- `init_db()` — create tables if not exist, called on app startup
- `record_query(query_text, datasets, context_doc_count, referenced_node_ids, prompt_tokens, completion_tokens, model, latency_ms)` — insert into `query_stats`
- `get_aggregate_stats()` — returns total queries, total tokens, estimated cost, average latency
- `get_query_history(limit=50)` — returns recent queries ordered by timestamp desc
- `refresh_kb_snapshots()` — queries cognee for each dataset's node/edge/doc counts, upserts into `kb_snapshots`. Sets `display_name` to the KB config's `name` field (from `knowledge_bases.py` config) on first insert, or falls back to `dataset_name` if no config exists. Does not overwrite an existing `display_name` on refresh. Sets `last_cognify` to the most recent `updated_at` timestamp from cognee's dataset metadata, or `null` if unavailable. When cognify is triggered via the admin panel's rebuild button, update `last_cognify` to the current time for the affected dataset.
- `get_kb_snapshot(dataset_name)` — returns single KB stats
- `get_all_kb_snapshots()` — returns all KB stats
- `rename_kb(dataset_name, display_name)` — updates display_name in `kb_snapshots`

### Router: `stats.py`

| Method | Path | Purpose |
|--------|------|---------|
| GET | /api/stats/aggregate | Summary cards data (total queries, tokens, cost, avg latency) |
| GET | /api/stats/queries | Query history table (recent 50) |
| GET | /api/stats/kb/{name} | Per-KB snapshot |
| GET | /api/stats/kb | All KB snapshots (for Brains page) |
| POST | /api/stats/kb/refresh | Refresh all KB snapshots from cognee |
| PUT | /api/stats/kb/{name}/rename | Rename a KB's display name |

### Token Extraction

Cognee uses litellm under the hood. litellm supports a `success_callback` mechanism that fires after each LLM call with the full response including token usage. The approach:

1. Wrap the `cognee.search()` call in `chat_service.py` with timing (`time.perf_counter()`)
2. **Primary method**: Register a `litellm.success_callback` that accumulates `usage.prompt_tokens` and `usage.completion_tokens` into a thread-local or context variable. This captures tokens from all LLM calls made during the search, even nested ones inside cognee.
3. **Fallback**: If the callback approach proves incompatible with cognee's litellm usage (e.g., cognee resets callbacks), inspect the `cognee.search()` return objects for `.usage` or `.metadata` attributes. If neither works, record `0` tokens and track latency only.
4. Record stats via `stats_service.record_query()` before returning the chat response
5. **Investigation needed at implementation time**: Before writing the callback, check how cognee initializes litellm (grep for `litellm.success_callback` and `litellm.callbacks` in the cognee source) to confirm we won't conflict.

### Cost Estimation

Simple lookup table in `stats_service.py`:

```python
MODEL_COSTS_PER_1K = {
    "gpt-4o-mini": {"prompt": 0.00015, "completion": 0.0006},
    "gpt-4o": {"prompt": 0.0025, "completion": 0.01},
    # Add more as needed
}
```

Estimated cost = `(prompt_tokens / 1000 * rate) + (completion_tokens / 1000 * rate)`. Displayed as "~$0.003" in the UI. If the model is not in the lookup table, display "N/A" for cost instead of a misleading zero.

## 2. My Brains Page

### Route: `/brains`

New Next.js page at `frontend/src/app/brains/page.tsx`.

### Layout

- **NavBar** updated with three links: `Knowledge Graph | Brains | Admin` (keeps existing "Knowledge Graph" label)
- **Page header**: "My Brains" title + subtitle "Select one or more knowledge graphs to explore"
- **"Open Selected →" button**: appears enabled when 1+ cards selected. Navigates to `/?kbs=dataset1,dataset2`
- **Card grid**: 3-column responsive grid of BrainCard components
- **"+ Create New Brain" card**: dashed border, opens creation flow (name + dataset_name input, then redirects to admin for document upload)
- **Rename hint**: "Double-click a brain name to rename it" below the grid

### BrainCard Component

Each card displays:
- Brain icon (colored by position in palette)
- Display name (double-click to edit inline)
- Dataset name (muted, below display name)
- Stats row: nodes (cyan) | edges (purple) | docs (amber)
- "Last built: [date]" footer
- Selection checkbox (top-right corner)

States:
- **Default**: `#1e293b` background, `#334155` border
- **Selected**: `#22d3ee` border, cyan checkmark in top-right
- **Hover**: slightly lighter background

Interactions:
- **Click card** → toggle selection (multi-select supported)
- **Double-click name** → inline editable text field, blur/enter to save (calls `PUT /api/stats/kb/{name}/rename`)
- **Card data** sourced from `GET /api/stats/kb` (all KB snapshots)

### Navigation Flow

1. User opens `/brains`
2. Page calls `GET /api/stats/kb` to load cards immediately (cached snapshots), then fires `POST /api/stats/kb/refresh` in the background. When refresh completes, re-fetches `GET /api/stats/kb` to update counts. This avoids blocking page load on slow graph queries.
3. User selects 1+ brains by clicking cards
4. User clicks "Open Selected →"
5. Navigates to `/?kbs=eos_knowledge,spin_selling` (comma-separated dataset names)
6. Main page reads `kbs` query param, passes to KBSelector as initial selection
7. KBSelector in chat panel can still adjust KBs mid-session

### Create New Brain Flow

1. User clicks "+ Create New Brain" card
2. Inline form appears: name input + dataset_name input + "Create" button
3. Calls `POST /api/knowledge-bases` (existing endpoint) to create the KB config
4. Calls `POST /api/stats/kb/refresh` to create the snapshot entry
5. Redirects to `/admin` for document upload into the new KB

Note: Newly created brains are not auto-added to `active_knowledge_bases`. The user activates them by selecting from the Brains page and clicking "Open Selected".

## 3. Admin Stats Dashboard

### Placement

New section added at the **top** of the existing `/admin` page, above the current document table and config panels.

### Summary Cards Row

Four cards in a horizontal row:

| Card | Value | Format |
|------|-------|--------|
| Total Queries | count from `query_stats` | "142" |
| Tokens Used | sum of prompt + completion | "48.2K" |
| Est. Cost | derived from tokens × model rate | "~$0.03" |
| Avg Latency | mean of `latency_ms` | "1.4s" |

Styling: dark cards (`#1e293b`) with large cyan numbers, muted labels below.

### Query History Table

Collapsible section below the summary cards. Shows recent 50 queries.

| Column | Format |
|--------|--------|
| Timestamp | relative ("2h ago") |
| Question | truncated to ~60 chars |
| KBs | dataset names, comma-separated |
| Tokens | "847 + 396" (prompt + completion) |
| Latency | "1.4s" |
| Model | "gpt-4o-mini" |

Sorted by timestamp descending. No pagination for v1.2 (50 rows is sufficient for a PoC).

### Data Source

- Summary cards: `GET /api/stats/aggregate`
- Query history: `GET /api/stats/queries`
- Loaded on admin page mount, no auto-refresh

## 4. Chat Response Token Counts

### Display

After each AI response in the chat panel, below the existing traversal stats line, add:

```
⚡ 1,243 tokens (847 prompt + 396 completion) · gpt-4o-mini · 1.4s
```

- Color: `#64748b` (muted slate)
- Font size: 12px
- Always visible (no collapse toggle — it's one line)

### Data Flow

1. `chat_service.py` captures timing and token usage
2. Response payload gains new fields: `prompt_tokens`, `completion_tokens`, `model`, `latency_ms`
3. `ChatMessage.tsx` renders the token line when these fields are present
4. Backwards compatible — if fields are missing (e.g., old responses in session), line doesn't render

### Error States

- **No brains exist**: Show only the "+ Create New Brain" card with a prompt message
- **Refresh fails** (cognee unreachable): Show cached data with a muted warning "Stats may be stale"
- **Rename fails**: Revert inline edit to previous value, show brief toast/inline error
- **Stats endpoints fail**: Stats section in admin shows "Unable to load stats" placeholder

## 5. Type Changes

### `frontend/src/lib/types.ts`

Add to `ChatMessage` interface:
```typescript
prompt_tokens?: number;
completion_tokens?: number;
model?: string;
latency_ms?: number;
```

### API Response Schemas

**`GET /api/stats/aggregate`**:
```json
{
  "total_queries": 142,
  "total_tokens": 48200,
  "total_prompt_tokens": 32100,
  "total_completion_tokens": 16100,
  "estimated_cost": 0.03,
  "avg_latency_ms": 1400
}
```

**`GET /api/stats/queries`**:
```json
{
  "queries": [
    {
      "id": 1,
      "query_text": "What are the 6 key components?",
      "datasets_queried": ["eos_knowledge"],
      "context_doc_count": 0,
      "prompt_tokens": 847,
      "completion_tokens": 396,
      "model": "gpt-4o-mini",
      "latency_ms": 1400,
      "timestamp": "2026-03-23T10:30:00Z"
    }
  ]
}
```

Note: `referenced_node_ids` is stored in the DB but excluded from the query history response to reduce payload size.
```

**`GET /api/stats/kb`**:
```json
{
  "snapshots": [
    {
      "dataset_name": "eos_knowledge",
      "display_name": "EOS Knowledge",
      "node_count": 826,
      "edge_count": 2931,
      "doc_count": 5,
      "last_cognify": "2026-03-22T14:00:00Z",
      "updated_at": "2026-03-23T10:00:00Z"
    }
  ]
}
```

### Query Param Handling

The main page (`page.tsx`) is a client component (`"use client"`). It reads `kbs` from the URL using Next.js `useSearchParams()` hook:

```typescript
const searchParams = useSearchParams();
const kbsParam = searchParams.get("kbs");
const initialKBs = kbsParam ? kbsParam.split(",") : undefined;
```

If `initialKBs` is defined, pass it to `ChatPanel`/`KBSelector` as the initial selection. If undefined, fall back to current behavior (all KBs).

## 6. Dependencies

Add `aiosqlite` to `eos-oracle/backend/requirements.txt`. It is already a transitive dependency of cognee but should be explicitly listed.

## 7. File Changes

### New Files

| File | Purpose |
|------|---------|
| `backend/services/stats_service.py` | Stats DB init, record, query, KB snapshots |
| `backend/routers/stats.py` | Stats API endpoints |
| `frontend/src/app/brains/page.tsx` | My Brains page |
| `frontend/src/components/BrainCard.tsx` | Individual brain card |
| `frontend/src/components/StatsCards.tsx` | Admin summary stat cards |
| `frontend/src/components/QueryHistory.tsx` | Admin query history table |
| `frontend/src/hooks/useStats.ts` | Stats data fetching hook |

### Modified Files

| File | Change |
|------|--------|
| `backend/services/chat_service.py` | Add timing, token capture, stats recording |
| `backend/main.py` | Register stats router, call `stats_service.init_db()` on startup |
| `frontend/src/components/NavBar.tsx` | Add "Brains" link |
| `frontend/src/components/ChatMessage.tsx` | Add token stats line |
| `frontend/src/app/page.tsx` | Read `kbs` query param for pre-selection |
| `frontend/src/app/admin/page.tsx` | Add stats section at top |
| `frontend/src/lib/api.ts` | Add stats + KB snapshot endpoints |
| `frontend/src/lib/types.ts` | Add token/latency fields to ChatMessage interface |

## 8. Implementation Order

1. **Stats backend** — `stats_service.py`, `stats.py` router, DB init in `main.py`
2. **Chat integration** — modify `chat_service.py` to capture timing + tokens, record stats
3. **Chat UI** — add token line to `ChatMessage.tsx`
4. **API client** — add stats + KB endpoints to `api.ts`
5. **My Brains page** — `BrainCard.tsx`, `brains/page.tsx`, hooks
6. **Nav update** — add Brains link to `NavBar.tsx`
7. **Main page KB params** — read `kbs` query param in `page.tsx`
8. **Admin stats** — `StatsCards.tsx`, `QueryHistory.tsx`, update admin page

## 9. Future Considerations (Not v1.2)

- **Light mode with clay tones and "Claude orange" CTA color** — v2.0 theming pass
- **Ingestion token tracking** — requires hooking into cognee's LLM gateway callbacks
- **Hot Concepts leaderboard** — rank nodes by reference frequency across queries
- **Stats bar on main graph view** — "N nodes · M edges · Q queries today"
- **Query history pagination** — if query volume grows beyond 50
- **Model comparison view** — side-by-side cost/quality comparison across LLMs
