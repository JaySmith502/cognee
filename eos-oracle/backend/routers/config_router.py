from fastapi import APIRouter
from models import AppConfig
from config import load_config, save_config

router = APIRouter(prefix="/api/config", tags=["config"])


@router.get("")
async def get_config():
    """Get current app configuration."""
    return load_config()


@router.put("")
async def update_config(config: AppConfig):
    """Update app configuration."""
    save_config(config.model_dump())
    return {"status": "saved"}
