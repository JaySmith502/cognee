# eos-oracle/backend/services/cognee_service.py
import cognee
from cognee import SearchType
from cognee.infrastructure.databases.graph import get_graph_engine
from uuid import UUID
from typing import Optional


async def add_document(file_path: str, dataset_name: str) -> dict:
    """Ingest a document into a cognee dataset."""
    await cognee.add(file_path, dataset_name=dataset_name)
    return {"status": "added", "dataset_name": dataset_name}


async def run_cognify(dataset_name: str) -> dict:
    """Build/rebuild the knowledge graph for a dataset."""
    await cognee.cognify(datasets=[dataset_name])
    return {"status": "cognified", "dataset_name": dataset_name}


async def search_graph(
    query: str,
    dataset_names: list[str],
    system_prompt: Optional[str] = None,
) -> list[dict]:
    """Search across one or more datasets using cognee. Returns merged results."""
    import asyncio

    async def search_one(ds: str) -> list[dict]:
        results = await cognee.search(
            query_text=query,
            query_type=SearchType.GRAPH_COMPLETION,
            datasets=ds,
            system_prompt=system_prompt,
            only_context=True,
        )
        out = []
        for r in results:
            result_data = r.get("search_result", r) if isinstance(r, dict) else (
                r.search_result if hasattr(r, "search_result") else str(r)
            )
            out.append({
                "dataset_name": ds,
                "search_result": result_data,
            })
        return out

    gathered = await asyncio.gather(*[search_one(ds) for ds in dataset_names])
    return [item for sublist in gathered for item in sublist]


async def get_graph_data() -> dict:
    """Get full graph node/edge data for visualization.

    Sets user/dataset context so the scoped graph engine returns data
    from the user's knowledge bases (multi-tenant isolation).
    """
    from cognee.modules.users.methods import get_default_user
    from cognee.context_global_variables import set_database_global_context_variables

    user = await get_default_user()
    ds_list = await cognee.datasets.list_datasets()

    # Aggregate graph data across all datasets
    all_nodes = []
    all_edges = []

    for ds in ds_list:
        await set_database_global_context_variables(ds.id, user.id)
        graph_engine = await get_graph_engine()
        raw_nodes, raw_edges = await graph_engine.get_graph_data()
        all_nodes.extend(raw_nodes)
        all_edges.extend(raw_edges)

    raw_nodes = all_nodes
    raw_edges = all_edges

    nodes = []
    for node_id, props in raw_nodes:
        nodes.append({
            "id": str(node_id),
            "name": props.get("name", props.get("id", str(node_id))),
            "type": props.get("type", props.get("_type", "unknown")),
            "description": props.get("description", ""),
        })

    edges = []
    for source_id, target_id, rel_name, props in raw_edges:
        edges.append({
            "source": str(source_id),
            "target": str(target_id),
            "relationship": rel_name,
        })

    conn_count = {}
    for e in edges:
        conn_count[e["source"]] = conn_count.get(e["source"], 0) + 1
        conn_count[e["target"]] = conn_count.get(e["target"], 0) + 1
    for n in nodes:
        n["connections"] = conn_count.get(n["id"], 0)

    return {"nodes": nodes, "edges": edges}


async def list_datasets() -> list[dict]:
    """List all cognee datasets."""
    ds_list = await cognee.datasets.list_datasets()
    return [
        {
            "id": str(ds.id),
            "name": ds.name,
        }
        for ds in ds_list
    ]


async def delete_dataset(dataset_id: str) -> dict:
    """Empty a dataset."""
    await cognee.datasets.empty_dataset(UUID(dataset_id))
    return {"status": "deleted"}
