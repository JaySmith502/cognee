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
