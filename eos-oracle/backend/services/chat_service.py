# eos-oracle/backend/services/chat_service.py
import re
import cognee
from cognee import SearchType
from services.cognee_service import get_graph_data


async def chat_completion(
    question: str,
    dataset_names: list[str],
    system_prompt: str,
    context_docs: list[dict] | None = None,
) -> dict:
    """Full chat flow: search KG with LLM completion, extract node refs.

    Uses cognee's GRAPH_COMPLETION which handles both graph traversal
    AND LLM completion in one call. We pass the system prompt and
    ephemeral context docs via the system_prompt parameter.
    """

    # 1. Build system prompt with ephemeral context docs
    full_system_prompt = (
        f"{system_prompt}\n\n"
        "When you reference a concept from the knowledge graph, wrap it in "
        "double brackets like [[Concept Name]] so the system can highlight "
        "it in the graph visualization."
    )

    if context_docs:
        doc_parts = [
            f"[Context Document: {doc['name']}]\n{doc['content']}"
            for doc in context_docs
        ]
        full_system_prompt += (
            "\n\nThe user has provided these documents as additional context. "
            "Use them to inform your response but they are NOT part of the "
            "permanent knowledge graph:\n\n" + "\n\n---\n\n".join(doc_parts)
        )

    # 2. Search with GRAPH_COMPLETION — cognee handles graph traversal + LLM
    all_results = []
    for ds in dataset_names:
        results = await cognee.search(
            query_text=question,
            query_type=SearchType.GRAPH_COMPLETION,
            datasets=ds,
            system_prompt=full_system_prompt,
        )
        all_results.extend(results)

    # 3. Extract response text from results
    response_text = ""
    for r in all_results:
        if isinstance(r, dict):
            sr = r.get("search_result", r)
        elif hasattr(r, "search_result"):
            sr = r.search_result
        else:
            sr = r

        if isinstance(sr, list):
            response_text += "\n".join(str(item) for item in sr)
        else:
            response_text += str(sr)

    if not response_text:
        response_text = "No results found in the knowledge graph."

    # 4. Extract [[referenced nodes]] from the response
    bracketed = re.findall(r"\[\[(.+?)\]\]", response_text)

    # 5. Match referenced names to actual node IDs
    #    First try bracket matches, then fuzzy-match node names found in response text
    graph_data = await get_graph_data()
    node_name_to_id = {n["name"].lower(): n["id"] for n in graph_data["nodes"]}
    referenced_node_ids = []
    seen_ids = set()

    # Exact bracket matches
    for ref in bracketed:
        node_id = node_name_to_id.get(ref.lower())
        if node_id and node_id not in seen_ids:
            referenced_node_ids.append(node_id)
            seen_ids.add(node_id)

    # Fuzzy: find node names mentioned in the response text (min 4 chars to avoid noise)
    response_lower = response_text.lower()
    for name, node_id in node_name_to_id.items():
        if len(name) >= 4 and node_id not in seen_ids and name in response_lower:
            referenced_node_ids.append(node_id)
            seen_ids.add(node_id)

    # Cap at 15 most relevant nodes to avoid over-highlighting
    referenced_node_ids = referenced_node_ids[:15]

    # 6. Clean the brackets from display text
    clean_response = re.sub(r"\[\[(.+?)\]\]", r"\1", response_text)

    return {
        "response": clean_response,
        "referenced_nodes": referenced_node_ids,
        "traversal_stats": {
            "hops": len(all_results),
            "nodes": len(set(referenced_node_ids)),
            "edges": 0,
        },
    }
