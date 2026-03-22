from fastapi import APIRouter
from models import ChatRequest, ChatResponse, TraversalStats
from services.chat_service import chat_completion
from config import load_config, get_active_kbs

router = APIRouter(prefix="/api/chat", tags=["chat"])


@router.post("", response_model=ChatResponse)
async def chat(request: ChatRequest):
    """Send a question, get a graph-backed LLM response with node references."""
    kb_names = request.knowledge_bases or get_active_kbs()

    config = load_config()
    system_prompts = []
    for kb_name in kb_names:
        kb_config = config["knowledge_bases"].get(kb_name, {})
        if kb_config.get("system_prompt"):
            system_prompts.append(kb_config["system_prompt"])

    combined_prompt = "\n\n".join(system_prompts) or "You are a knowledgeable assistant."

    result = await chat_completion(
        question=request.question,
        dataset_names=kb_names,
        system_prompt=combined_prompt,
        context_docs=request.context_docs or None,
    )

    return ChatResponse(
        response=result["response"],
        referenced_nodes=result["referenced_nodes"],
        traversal_stats=TraversalStats(**result["traversal_stats"]),
    )
