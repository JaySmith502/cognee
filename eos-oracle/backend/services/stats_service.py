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
