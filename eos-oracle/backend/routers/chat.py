import traceback
from fastapi import APIRouter
from models import ChatRequest, ChatResponse, TraversalStats
from services.chat_service import chat_completion
from config import load_config, get_active_kbs

router = APIRouter(prefix="/api/chat", tags=["chat"])


@router.post("", response_model=ChatResponse)
async def chat(request: ChatRequest):
    """Send a question, get a graph-backed LLM response with node references."""
    try:
        kb_names = request.knowledge_bases or get_active_kbs()

        config = load_config()
        system_prompts = []
        for kb_name in kb_names:
            kb_config = config["knowledge_bases"].get(kb_name, {})
            if kb_config.get("system_prompt"):
                system_prompts.append(kb_config["system_prompt"])

        combined_prompt = "\n\n".join(system_prompts) or "You are a knowledgeable assistant."

        print(f"[CHAT] Question: {request.question}")
        print(f"[CHAT] KBs: {kb_names}")
        print(f"[CHAT] Calling chat_completion...")

        result = await chat_completion(
            question=request.question,
            dataset_names=kb_names,
            system_prompt=combined_prompt,
            context_docs=request.context_docs or None,
        )

        print(f"[CHAT] Response length: {len(result['response'])}")

        return ChatResponse(
            response=result["response"],
            referenced_nodes=result["referenced_nodes"],
            traversal_stats=TraversalStats(**result["traversal_stats"]),
            prompt_tokens=result.get("prompt_tokens", 0),
            completion_tokens=result.get("completion_tokens", 0),
            model=result.get("model", ""),
            latency_ms=result.get("latency_ms", 0),
        )
    except Exception as e:
        print(f"[CHAT ERROR] {type(e).__name__}: {e}")
        traceback.print_exc()
        return ChatResponse(
            response=f"Error: {type(e).__name__}: {str(e)}",
            referenced_nodes=[],
            traversal_stats=TraversalStats(),
        )
