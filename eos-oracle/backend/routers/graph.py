from fastapi import APIRouter
from services.cognee_service import get_graph_data

router = APIRouter(prefix="/api/graph", tags=["graph"])


@router.get("")
async def get_graph():
    """Return full graph data for visualization."""
    return await get_graph_data()
