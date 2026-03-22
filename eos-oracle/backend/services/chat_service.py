# eos-oracle/backend/services/chat_service.py
from typing import Optional
from services.cognee_service import search_graph, get_graph_data
from cognee.infrastructure.llm.get_llm_client import get_llm_client


async def chat_completion(
    question: str,
    dataset_names: list[str],
    system_prompt: str,
    context_docs: list[dict] = None,
) -> dict:
    """Full chat flow: search KG, build prompt, call LLM, extract node refs."""

    # 1. Search the knowledge graph for relevant context
    kg_results = await search_graph(
        query=question,
        dataset_names=dataset_names,
    )

    # 2. Build the context from KG results
    kg_context_parts = []
    for r in kg_results:
        result = r["search_result"]
        if isinstance(result, list):
            kg_context_parts.extend(str(item) for item in result)
        else:
            kg_context_parts.append(str(result))
    kg_context = "\n\n".join(kg_context_parts)

    # 3. Build ephemeral context from uploaded docs
    doc_context = ""
    if context_docs:
        doc_parts = [
            f"[Context Document: {doc['name']}]\n{doc['content']}"
            for doc in context_docs
        ]
        doc_context = (
            "\n\nThe user has provided these documents as additional context. "
            "Use them to inform your response but they are NOT part of the "
            "permanent knowledge graph:\n\n" + "\n\n---\n\n".join(doc_parts)
        )

    # 4. Build the full system prompt
    full_system_prompt = (
        f"{system_prompt}\n\n"
        f"Use the following knowledge graph context to answer the user's question. "
        f"Reference specific concepts and relationships from the graph. "
        f"When you reference a concept, wrap it in double brackets like [[Concept Name]] "
        f"so the system can highlight it in the graph visualization.\n\n"
        f"Knowledge Graph Context:\n{kg_context}"
        f"{doc_context}"
    )

    # 5. Call LLM for completion
    llm_client = get_llm_client()
    response = await llm_client.acreate_structured_output(
        text_input=question,
        system_prompt=full_system_prompt,
        response_model=None,
    )

    response_text = str(response) if response else "No response generated."

    # 6. Extract [[referenced nodes]] from the response
    import re
    referenced = re.findall(r"\[\[(.+?)\]\]", response_text)

    # 7. Match referenced names to actual node IDs
    graph_data = await get_graph_data()
    node_name_to_id = {n["name"].lower(): n["id"] for n in graph_data["nodes"]}
    referenced_node_ids = []
    for ref in referenced:
        node_id = node_name_to_id.get(ref.lower())
        if node_id:
            referenced_node_ids.append(node_id)

    # Clean the brackets from display text
    clean_response = re.sub(r"\[\[(.+?)\]\]", r"\1", response_text)

    return {
        "response": clean_response,
        "referenced_nodes": referenced_node_ids,
        "traversal_stats": {
            "hops": len(kg_results),
            "nodes": len(set(referenced_node_ids)),
            "edges": len(kg_context_parts),
        },
    }
