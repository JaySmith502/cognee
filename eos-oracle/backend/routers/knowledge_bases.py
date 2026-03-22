from fastapi import APIRouter
from models import KnowledgeBaseConfig
from config import load_config, save_config

router = APIRouter(prefix="/api/knowledge-bases", tags=["knowledge-bases"])


@router.get("")
async def list_knowledge_bases():
    """List all knowledge bases."""
    config = load_config()
    return [
        {"dataset_name": k, **v}
        for k, v in config["knowledge_bases"].items()
    ]


@router.post("")
async def create_knowledge_base(kb: KnowledgeBaseConfig):
    """Create a new knowledge base."""
    config = load_config()
    config["knowledge_bases"][kb.dataset_name] = {
        "name": kb.name,
        "system_prompt": kb.system_prompt,
    }
    save_config(config)
    return {"status": "created", "dataset_name": kb.dataset_name}


@router.put("/{dataset_name}")
async def update_knowledge_base(dataset_name: str, kb: KnowledgeBaseConfig):
    """Update a knowledge base config."""
    config = load_config()
    if dataset_name in config["knowledge_bases"]:
        config["knowledge_bases"][dataset_name] = {
            "name": kb.name,
            "system_prompt": kb.system_prompt,
        }
        save_config(config)
    return {"status": "updated"}


@router.delete("/{dataset_name}")
async def delete_knowledge_base(dataset_name: str):
    """Delete a knowledge base config."""
    config = load_config()
    config["knowledge_bases"].pop(dataset_name, None)
    if dataset_name in config.get("active_knowledge_bases", []):
        config["active_knowledge_bases"].remove(dataset_name)
    save_config(config)
    return {"status": "deleted"}
