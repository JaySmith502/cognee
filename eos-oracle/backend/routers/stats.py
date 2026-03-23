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
