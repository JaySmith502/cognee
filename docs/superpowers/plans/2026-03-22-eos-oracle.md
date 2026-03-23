# EOS Oracle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a polished web app that ingests books into a cognee knowledge graph, visualizes it with a neural-network-style 3D graph, and provides graph-backed chat with ephemeral context doc support and federated multi-KG querying.

**Architecture:** FastAPI backend wrapping cognee's SDK, Next.js 14 frontend with react-force-graph-3d for visualization. Multi-knowledge-base config system backed by a local JSON file. Each KB maps to a cognee dataset for isolated graphs. Chat queries one or more KBs and merges results at the prompt layer.

**Tech Stack:** Python/FastAPI, cognee SDK, Next.js 14, React, TypeScript, Tailwind CSS, react-force-graph-3d, Three.js

**Spec:** `docs/superpowers/specs/2026-03-22-eos-oracle-design.md`

---

## File Structure

```
eos-oracle/
├── backend/
│   ├── main.py                    # FastAPI app, CORS, router mounting
│   ├── config.py                  # Config loading/saving (JSON file)
│   ├── models.py                  # Pydantic request/response models
│   ├── routers/
│   │   ├── __init__.py
│   │   ├── graph.py               # GET /api/graph — graph data for viz
│   │   ├── chat.py                # POST /api/chat — KG search + LLM
│   │   ├── documents.py           # CRUD /api/documents
│   │   ├── config_router.py       # GET/PUT /api/config
│   │   └── knowledge_bases.py     # CRUD /api/knowledge-bases
│   ├── services/
│   │   ├── __init__.py
│   │   ├── cognee_service.py      # Thin wrapper around cognee SDK
│   │   ├── chat_service.py        # Orchestrate search + context + LLM
│   │   └── file_service.py        # Extract text from uploaded files
│   ├── oracle_config.json         # Persisted config (gitignored)
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   │   ├── layout.tsx         # Root layout with nav bar
│   │   │   ├── page.tsx           # Main view: graph + chat split
│   │   │   ├── admin/
│   │   │   │   └── page.tsx       # Admin panel page
│   │   │   └── globals.css        # Global styles + dark theme
│   │   ├── components/
│   │   │   ├── NavBar.tsx         # Top nav with dynamic title
│   │   │   ├── Graph3D.tsx        # react-force-graph-3d wrapper
│   │   │   ├── GraphFocusBadge.tsx # "Focused: N of M nodes" overlay
│   │   │   ├── ChatPanel.tsx      # Chat message list + input
│   │   │   ├── ChatInput.tsx      # Input bar with + button and send
│   │   │   ├── ChatMessage.tsx    # Single message bubble (user/AI)
│   │   │   ├── ContextChip.tsx    # Removable "context only" badge
│   │   │   ├── KBSelector.tsx     # Multi-select KB chips for chat
│   │   │   ├── AdminConfig.tsx    # System prompt editor + app title
│   │   │   ├── AdminDocuments.tsx # Document table + upload dropzone
│   │   │   ├── AdminKBList.tsx    # Knowledge base management
│   │   │   └── TraversalStats.tsx # "3 hops, 6 nodes, 8 edges"
│   │   ├── lib/
│   │   │   ├── api.ts             # Backend API client (fetch wrappers)
│   │   │   ├── graph-theme.ts     # Neural network visual constants
│   │   │   └── types.ts           # Shared TypeScript types
│   │   └── hooks/
│   │       ├── useGraphData.ts    # Fetch + refresh graph data
│   │       ├── useChat.ts         # Chat state management
│   │       └── useConfig.ts       # Config state management
│   ├── package.json
│   ├── tsconfig.json
│   ├── tailwind.config.ts
│   ├── postcss.config.js
│   └── next.config.js
└── README.md
```

---

## Task 1: Backend Scaffolding + Config System

**Files:**
- Create: `eos-oracle/backend/main.py`
- Create: `eos-oracle/backend/config.py`
- Create: `eos-oracle/backend/models.py`
- Create: `eos-oracle/backend/routers/__init__.py`
- Create: `eos-oracle/backend/services/__init__.py`
- Create: `eos-oracle/backend/requirements.txt`

- [ ] **Step 1: Create the eos-oracle directory structure**

```bash
mkdir -p eos-oracle/backend/routers eos-oracle/backend/services
```

- [ ] **Step 2: Write requirements.txt**

```
# eos-oracle/backend/requirements.txt
fastapi>=0.115.0
uvicorn>=0.34.0
python-multipart>=0.0.22
pydantic>=2.10.0
aiofiles>=23.2.1
pypdf>=6.6.2
python-docx>=1.1.0
```

No cognee dependency here — we import it from the parent project since we're in the same repo.

- [ ] **Step 3: Write config.py — JSON-backed config system**

```python
# eos-oracle/backend/config.py
import json
from pathlib import Path
from typing import Optional

CONFIG_PATH = Path(__file__).parent / "oracle_config.json"

DEFAULT_CONFIG = {
    "knowledge_bases": {
        "eos_knowledge": {
            "name": "EOS Oracle",
            "system_prompt": (
                "You are an EOS (Entrepreneurial Operating System) oracle with deep knowledge "
                "of Gino Wickman's methodology. When answering questions, reference specific EOS "
                "concepts, tools, and chapters. Connect ideas across the Six Key Components: "
                "Vision, People, Data, Issues, Process, and Traction. When analyzing documents "
                "provided as context, relate the content back to EOS principles and identify "
                "actionable insights based on the framework."
            ),
        }
    },
    "active_knowledge_bases": ["eos_knowledge"],
}


def load_config() -> dict:
    if CONFIG_PATH.exists():
        with open(CONFIG_PATH) as f:
            return json.load(f)
    return DEFAULT_CONFIG.copy()


def save_config(config: dict) -> None:
    with open(CONFIG_PATH, "w") as f:
        json.dump(config, f, indent=2)


def get_kb_config(dataset_name: str) -> Optional[dict]:
    config = load_config()
    return config["knowledge_bases"].get(dataset_name)


def get_active_kbs() -> list[str]:
    config = load_config()
    return config.get("active_knowledge_bases", ["eos_knowledge"])


def get_app_title() -> str:
    config = load_config()
    active = config.get("active_knowledge_bases", ["eos_knowledge"])
    if active:
        kb = config["knowledge_bases"].get(active[0], {})
        return kb.get("name", "Knowledge Oracle")
    return "Knowledge Oracle"
```

- [ ] **Step 4: Write models.py — Pydantic request/response models**

```python
# eos-oracle/backend/models.py
from pydantic import BaseModel
from typing import Optional
from uuid import UUID


class ChatRequest(BaseModel):
    question: str
    context_docs: list[dict] = []  # [{name: str, content: str}]
    knowledge_bases: list[str] = []  # dataset names to query


class TraversalStats(BaseModel):
    hops: int = 0
    nodes: int = 0
    edges: int = 0


class ChatResponse(BaseModel):
    response: str
    referenced_nodes: list[str] = []
    traversal_stats: TraversalStats = TraversalStats()


class GraphNode(BaseModel):
    id: str
    name: str
    type: str = "unknown"
    description: str = ""
    connections: int = 0
    kb_source: str = ""  # which knowledge base this node came from


class GraphEdge(BaseModel):
    source: str
    target: str
    relationship: str = ""


class GraphData(BaseModel):
    nodes: list[GraphNode]
    edges: list[GraphEdge]


class DocumentInfo(BaseModel):
    id: str
    name: str
    dataset_name: str
    status: str = "ingested"


class KnowledgeBaseConfig(BaseModel):
    dataset_name: str
    name: str
    system_prompt: str


class AppConfig(BaseModel):
    knowledge_bases: dict[str, dict]
    active_knowledge_bases: list[str]
```

- [ ] **Step 5: Write main.py — FastAPI app shell**

```python
# eos-oracle/backend/main.py
import sys
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

# Add parent cognee project to path
sys.path.insert(0, str(Path(__file__).parent.parent.parent))

from config import get_app_title

app = FastAPI(title="EOS Oracle API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
async def health():
    return {"status": "ok", "title": get_app_title()}
```

- [ ] **Step 6: Test the backend starts**

```bash
cd eos-oracle/backend
python -m uvicorn main:app --reload --port 8080
# Visit http://localhost:8080/api/health
# Expected: {"status": "ok", "title": "EOS Oracle"}
```

- [ ] **Step 7: Commit**

```bash
git add eos-oracle/backend/
git commit -m "feat(eos-oracle): scaffold backend with config system and models"
```

---

## Task 2: Cognee Service Layer

**Files:**
- Create: `eos-oracle/backend/services/cognee_service.py`
- Create: `eos-oracle/backend/services/chat_service.py`
- Create: `eos-oracle/backend/services/file_service.py`

- [ ] **Step 1: Write cognee_service.py — thin wrapper around cognee SDK**

```python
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
    result = await cognee.cognify(datasets=[dataset_name])
    return {"status": "cognified", "dataset_name": dataset_name}


async def search_graph(
    query: str,
    dataset_names: list[str],
    system_prompt: Optional[str] = None,
) -> list[dict]:
    """Search across one or more datasets using cognee. Returns merged results.

    cognee.search() accepts datasets as a list of strings and supports
    a system_prompt parameter directly.
    """
    import asyncio

    async def search_one(ds: str) -> list[dict]:
        results = await cognee.search(
            query_text=query,
            query_type=SearchType.GRAPH_COMPLETION,
            datasets=ds,
            system_prompt=system_prompt,
            only_context=True,  # Get raw context, we'll do LLM completion ourselves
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

    # Query all datasets in parallel
    gathered = await asyncio.gather(*[search_one(ds) for ds in dataset_names])
    return [item for sublist in gathered for item in sublist]


async def get_graph_data(datasets: Optional[list[str]] = None) -> dict:
    """Get full graph node/edge data for visualization."""
    graph_engine = await get_graph_engine()
    raw_nodes, raw_edges = await graph_engine.get_graph_data()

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

    # Calculate connection counts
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
```

- [ ] **Step 2: Write file_service.py — extract text from uploaded files**

```python
# eos-oracle/backend/services/file_service.py
from pathlib import Path
import tempfile
import aiofiles


async def save_upload(file_name: str, file_content: bytes) -> str:
    """Save uploaded file to temp directory, return path."""
    upload_dir = Path(tempfile.gettempdir()) / "eos-oracle-uploads"
    upload_dir.mkdir(exist_ok=True)
    file_path = upload_dir / file_name
    async with aiofiles.open(file_path, "wb") as f:
        await f.write(file_content)
    return str(file_path)


async def extract_text(file_path: str) -> str:
    """Extract text content from a file for ephemeral context use."""
    path = Path(file_path)
    suffix = path.suffix.lower()

    if suffix == ".txt":
        async with aiofiles.open(path, "r", encoding="utf-8", errors="ignore") as f:
            return await f.read()

    elif suffix == ".pdf":
        from pypdf import PdfReader
        reader = PdfReader(str(path))
        text = []
        for page in reader.pages:
            page_text = page.extract_text()
            if page_text:
                text.append(page_text)
        return "\n".join(text)

    elif suffix == ".docx":
        from docx import Document
        doc = Document(str(path))
        return "\n".join(p.text for p in doc.paragraphs if p.text.strip())

    elif suffix == ".csv":
        async with aiofiles.open(path, "r", encoding="utf-8", errors="ignore") as f:
            return await f.read()

    else:
        async with aiofiles.open(path, "r", encoding="utf-8", errors="ignore") as f:
            return await f.read()
```

- [ ] **Step 3: Write chat_service.py — orchestrates KG search + context + LLM completion**

```python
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
        response_model=None,  # Plain text response
    )

    # If acreate_structured_output doesn't work for plain text, fall back:
    # This may need adjustment based on cognee's LLM client API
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
```

- [ ] **Step 4: Test cognee_service with a quick script**

```bash
cd eos-oracle/backend
python -c "
import asyncio, sys
sys.path.insert(0, '../../')
from services.cognee_service import get_graph_data
async def test():
    data = await get_graph_data()
    print(f'Nodes: {len(data[\"nodes\"])}, Edges: {len(data[\"edges\"])}')
asyncio.run(test())
"
```

Expected: Shows node/edge counts from the existing test data.

- [ ] **Step 4: Commit**

```bash
git add eos-oracle/backend/services/
git commit -m "feat(eos-oracle): add cognee service layer and file extraction"
```

---

## Task 3: Backend API Routers

**Files:**
- Create: `eos-oracle/backend/routers/graph.py`
- Create: `eos-oracle/backend/routers/chat.py`
- Create: `eos-oracle/backend/routers/documents.py`
- Create: `eos-oracle/backend/routers/config_router.py`
- Create: `eos-oracle/backend/routers/knowledge_bases.py`
- Modify: `eos-oracle/backend/main.py` — mount routers

- [ ] **Step 1: Write graph.py router**

```python
# eos-oracle/backend/routers/graph.py
from fastapi import APIRouter
from services.cognee_service import get_graph_data

router = APIRouter(prefix="/api/graph", tags=["graph"])


@router.get("")
async def get_graph():
    """Return full graph data for visualization."""
    return await get_graph_data()
```

- [ ] **Step 2: Write chat.py router**

```python
# eos-oracle/backend/routers/chat.py
from fastapi import APIRouter
from models import ChatRequest, ChatResponse, TraversalStats
from services.chat_service import chat_completion
from config import load_config, get_active_kbs

router = APIRouter(prefix="/api/chat", tags=["chat"])


@router.post("", response_model=ChatResponse)
async def chat(request: ChatRequest):
    """Send a question, get a graph-backed LLM response with node references."""
    # Determine which KBs to query
    kb_names = request.knowledge_bases or get_active_kbs()

    # Build combined system prompt from all selected KBs
    config = load_config()
    system_prompts = []
    for kb_name in kb_names:
        kb_config = config["knowledge_bases"].get(kb_name, {})
        if kb_config.get("system_prompt"):
            system_prompts.append(kb_config["system_prompt"])

    combined_prompt = "\n\n".join(system_prompts) or "You are a knowledgeable assistant."

    # Call chat_service which handles: KG search → prompt building → LLM → node extraction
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
```

- [ ] **Step 3: Write documents.py router**

```python
# eos-oracle/backend/routers/documents.py
from fastapi import APIRouter, UploadFile, File, Form
from services.cognee_service import add_document, run_cognify, list_datasets, delete_dataset
from services.file_service import save_upload

router = APIRouter(prefix="/api/documents", tags=["documents"])


@router.get("")
async def list_documents():
    """List all datasets/documents."""
    return await list_datasets()


@router.post("/upload")
async def upload_document(
    file: UploadFile = File(...),
    dataset_name: str = Form("eos_knowledge"),
):
    """Upload a document and ingest into the knowledge graph."""
    content = await file.read()
    file_path = await save_upload(file.filename, content)
    await add_document(file_path, dataset_name)
    await run_cognify(dataset_name)
    return {"status": "ingested", "filename": file.filename, "dataset_name": dataset_name}


@router.delete("/{dataset_id}")
async def delete_document(dataset_id: str):
    """Delete a dataset."""
    return await delete_dataset(dataset_id)


@router.post("/rebuild")
async def rebuild(dataset_name: str = Form("eos_knowledge")):
    """Re-run cognify on a dataset."""
    return await run_cognify(dataset_name)
```

- [ ] **Step 4: Write config_router.py**

```python
# eos-oracle/backend/routers/config_router.py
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
```

- [ ] **Step 5: Write knowledge_bases.py router**

```python
# eos-oracle/backend/routers/knowledge_bases.py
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
```

- [ ] **Step 6: Update main.py to mount all routers**

```python
# eos-oracle/backend/main.py
import sys
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

sys.path.insert(0, str(Path(__file__).parent.parent.parent))

from config import get_app_title
from routers import graph, chat, documents, config_router, knowledge_bases

app = FastAPI(title="EOS Oracle API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(graph.router)
app.include_router(chat.router)
app.include_router(documents.router)
app.include_router(config_router.router)
app.include_router(knowledge_bases.router)


@app.get("/api/health")
async def health():
    return {"status": "ok", "title": get_app_title()}
```

- [ ] **Step 7: Create routers/__init__.py**

```python
# eos-oracle/backend/routers/__init__.py
```

Empty file to make routers a package.

- [ ] **Step 8: Test backend starts and endpoints respond**

```bash
cd eos-oracle/backend
python -m uvicorn main:app --reload --port 8080
# Test: curl http://localhost:8080/api/health
# Test: curl http://localhost:8080/api/graph
# Test: curl http://localhost:8080/api/knowledge-bases
# Test: curl http://localhost:8080/docs  (Swagger UI)
```

- [ ] **Step 9: Commit**

```bash
git add eos-oracle/backend/
git commit -m "feat(eos-oracle): add all API routers — graph, chat, documents, config, knowledge bases"
```

---

## Task 4: Context Doc Upload Endpoint

**Files:**
- Create: `eos-oracle/backend/routers/context.py`
- Modify: `eos-oracle/backend/main.py` — mount context router

- [ ] **Step 1: Write context.py — extract text from uploaded context docs (ephemeral)**

```python
# eos-oracle/backend/routers/context.py
from fastapi import APIRouter, UploadFile, File
from services.file_service import save_upload, extract_text

router = APIRouter(prefix="/api/context", tags=["context"])


@router.post("/extract")
async def extract_context(file: UploadFile = File(...)):
    """Upload a context doc, extract text, return it. Not ingested into KG."""
    content = await file.read()
    file_path = await save_upload(file.filename, content)
    text = await extract_text(file_path)
    return {"name": file.filename, "content": text}
```

- [ ] **Step 2: Mount in main.py**

Add `from routers import context` and `app.include_router(context.router)` to main.py.

- [ ] **Step 3: Test with a sample file**

```bash
curl -X POST http://localhost:8080/api/context/extract \
  -F "file=@sample.txt"
# Expected: {"name": "sample.txt", "content": "...extracted text..."}
```

- [ ] **Step 4: Commit**

```bash
git add eos-oracle/backend/routers/context.py eos-oracle/backend/main.py
git commit -m "feat(eos-oracle): add context doc extraction endpoint for ephemeral chat docs"
```

---

## Task 5: Frontend Scaffolding

**Files:**
- Create: `eos-oracle/frontend/` — full Next.js project

- [ ] **Step 1: Scaffold Next.js project**

```bash
cd eos-oracle
npx create-next-app@latest frontend \
  --typescript \
  --tailwind \
  --eslint \
  --app \
  --src-dir \
  --import-alias "@/*" \
  --no-turbopack
```

- [ ] **Step 2: Install dependencies**

```bash
cd eos-oracle/frontend
npm install react-force-graph-3d three @types/three
```

- [ ] **Step 3: Write types.ts — shared TypeScript types**

```typescript
// eos-oracle/frontend/src/lib/types.ts
export interface GraphNode {
  id: string;
  name: string;
  type: string;
  description: string;
  connections: number;
  kb_source?: string;
}

export interface GraphEdge {
  source: string;
  target: string;
  relationship: string;
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  referenced_nodes?: string[];
  traversal_stats?: TraversalStats;
}

export interface TraversalStats {
  hops: number;
  nodes: number;
  edges: number;
}

export interface ContextDoc {
  name: string;
  content: string;
}

export interface KnowledgeBase {
  dataset_name: string;
  name: string;
  system_prompt: string;
}

export interface AppConfig {
  knowledge_bases: Record<string, { name: string; system_prompt: string }>;
  active_knowledge_bases: string[];
}
```

- [ ] **Step 4: Write api.ts — backend API client**

```typescript
// eos-oracle/frontend/src/lib/api.ts
const API_BASE = "http://localhost:8080";

async function fetchJSON<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, init);
  if (!res.ok) throw new Error(`API error: ${res.status}`);
  return res.json();
}

export const api = {
  health: () => fetchJSON<{ status: string; title: string }>("/api/health"),

  getGraph: () => fetchJSON<{ nodes: any[]; edges: any[] }>("/api/graph"),

  chat: (question: string, contextDocs: any[], knowledgeBases: string[]) =>
    fetchJSON<{ response: string; referenced_nodes: string[]; traversal_stats: any }>(
      "/api/chat",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question,
          context_docs: contextDocs,
          knowledge_bases: knowledgeBases,
        }),
      }
    ),

  getDocuments: () => fetchJSON<any[]>("/api/documents"),

  uploadDocument: (file: File, datasetName: string) => {
    const form = new FormData();
    form.append("file", file);
    form.append("dataset_name", datasetName);
    return fetchJSON<any>("/api/documents/upload", { method: "POST", body: form });
  },

  deleteDocument: (id: string) =>
    fetchJSON<any>(`/api/documents/${id}`, { method: "DELETE" }),

  rebuildGraph: (datasetName: string) => {
    const form = new FormData();
    form.append("dataset_name", datasetName);
    return fetchJSON<any>("/api/documents/rebuild", { method: "POST", body: form });
  },

  extractContext: async (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return fetchJSON<{ name: string; content: string }>("/api/context/extract", {
      method: "POST",
      body: form,
    });
  },

  getConfig: () => fetchJSON<any>("/api/config"),
  updateConfig: (config: any) =>
    fetchJSON<any>("/api/config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(config),
    }),

  getKnowledgeBases: () => fetchJSON<any[]>("/api/knowledge-bases"),
  createKB: (kb: any) =>
    fetchJSON<any>("/api/knowledge-bases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(kb),
    }),
  updateKB: (datasetName: string, kb: any) =>
    fetchJSON<any>(`/api/knowledge-bases/${datasetName}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(kb),
    }),
  deleteKB: (datasetName: string) =>
    fetchJSON<any>(`/api/knowledge-bases/${datasetName}`, { method: "DELETE" }),
};
```

- [ ] **Step 5: Write graph-theme.ts — neural network visual constants**

```typescript
// eos-oracle/frontend/src/lib/graph-theme.ts
export const neuralTheme = {
  background: "#0a0a1a",
  // Color palette that cycles for different node types
  palette: [
    "#22d3ee", // cyan
    "#a78bfa", // purple
    "#f59e0b", // amber
    "#10b981", // emerald
    "#f472b6", // pink
    "#60a5fa", // blue
    "#34d399", // green
    "#fb923c", // orange
  ],
  nodeSize: (connections: number) => Math.max(3, Math.min(12, 3 + connections * 0.8)),
  nodeOpacity: 0.9,
  edgeOpacity: 0.35,
  edgeWidth: 1.5,
  focus: {
    dimOpacity: 0.12,
    brightOpacity: 1.0,
    transitionMs: 800,
  },
  glowIntensity: 0.6,
};

export function getNodeColor(type: string, palette: string[]): string {
  // Deterministic color based on type string hash
  let hash = 0;
  for (let i = 0; i < type.length; i++) {
    hash = (hash << 5) - hash + type.charCodeAt(i);
    hash |= 0;
  }
  return palette[Math.abs(hash) % palette.length];
}
```

- [ ] **Step 6: Update globals.css for dark theme**

```css
/* eos-oracle/frontend/src/app/globals.css */
@tailwind base;
@tailwind components;
@tailwind utilities;

:root {
  --bg-primary: #0a0a1a;
  --bg-secondary: #0f172a;
  --bg-surface: #1e293b;
  --text-primary: #e2e8f0;
  --text-secondary: #94a3b8;
  --text-muted: #475569;
  --accent-cyan: #22d3ee;
  --accent-purple: #a78bfa;
  --accent-amber: #f59e0b;
  --border: #374151;
}

body {
  background: var(--bg-primary);
  color: var(--text-primary);
}
```

- [ ] **Step 7: Verify frontend starts**

```bash
cd eos-oracle/frontend
npm run dev
# Visit http://localhost:3000
```

- [ ] **Step 8: Commit**

```bash
git add eos-oracle/frontend/
git commit -m "feat(eos-oracle): scaffold Next.js frontend with types, API client, and neural theme"
```

---

## Task 6: Graph3D Visualization Component

**Files:**
- Create: `eos-oracle/frontend/src/components/Graph3D.tsx`
- Create: `eos-oracle/frontend/src/components/GraphFocusBadge.tsx`
- Create: `eos-oracle/frontend/src/hooks/useGraphData.ts`

- [ ] **Step 1: Write useGraphData hook**

```typescript
// eos-oracle/frontend/src/hooks/useGraphData.ts
"use client";
import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api";
import { GraphData } from "@/lib/types";

export function useGraphData() {
  const [data, setData] = useState<GraphData>({ nodes: [], edges: [] });
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api.getGraph();
      setData(result);
    } catch (err) {
      console.error("Failed to fetch graph:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { data, loading, refresh };
}
```

- [ ] **Step 2: Write Graph3D component with neural styling**

```typescript
// eos-oracle/frontend/src/components/Graph3D.tsx
"use client";
import { useRef, useCallback, useEffect, useMemo } from "react";
import dynamic from "next/dynamic";
import { neuralTheme, getNodeColor } from "@/lib/graph-theme";
import { GraphNode } from "@/lib/types";
import GraphFocusBadge from "./GraphFocusBadge";

// Dynamic import — react-force-graph-3d needs window
const ForceGraph3D = dynamic(() => import("react-force-graph-3d"), {
  ssr: false,
});

interface Graph3DProps {
  nodes: GraphNode[];
  edges: { source: string; target: string; relationship: string }[];
  focusedNodeIds?: string[];
  onNodeClick?: (node: GraphNode) => void;
}

export default function Graph3D({
  nodes,
  edges,
  focusedNodeIds = [],
  onNodeClick,
}: Graph3DProps) {
  const graphRef = useRef<any>(null);
  const focusSet = useMemo(() => new Set(focusedNodeIds), [focusedNodeIds]);
  const hasFocus = focusSet.size > 0;

  // Build graph data in the format react-force-graph expects
  const graphData = useMemo(
    () => ({
      nodes: nodes.map((n) => ({ ...n })),
      links: edges.map((e) => ({
        source: e.source,
        target: e.target,
        relationship: e.relationship,
      })),
    }),
    [nodes, edges]
  );

  // Animate camera to focused nodes
  useEffect(() => {
    if (!graphRef.current || focusedNodeIds.length === 0) return;
    const focusNodes = nodes.filter((n) => focusSet.has(n.id));
    if (focusNodes.length === 0) return;

    // Calculate centroid of focused nodes
    const graphNodes = graphRef.current.graphData().nodes;
    const matched = graphNodes.filter((n: any) => focusSet.has(n.id));
    if (matched.length === 0) return;

    const cx = matched.reduce((s: number, n: any) => s + (n.x || 0), 0) / matched.length;
    const cy = matched.reduce((s: number, n: any) => s + (n.y || 0), 0) / matched.length;
    const cz = matched.reduce((s: number, n: any) => s + (n.z || 0), 0) / matched.length;

    graphRef.current.cameraPosition(
      { x: cx, y: cy, z: cz + 200 },
      { x: cx, y: cy, z: cz },
      neuralTheme.focus.transitionMs
    );
  }, [focusedNodeIds, focusSet, nodes]);

  const handleBackgroundClick = useCallback(() => {
    if (graphRef.current && hasFocus) {
      // Reset camera to show full graph
      graphRef.current.zoomToFit(neuralTheme.focus.transitionMs);
    }
  }, [hasFocus]);

  return (
    <div className="relative w-full h-full">
      <ForceGraph3D
        ref={graphRef}
        graphData={graphData}
        backgroundColor={neuralTheme.background}
        nodeVal={(node: any) => neuralTheme.nodeSize(node.connections || 0)}
        nodeColor={(node: any) => {
          const color = getNodeColor(node.type || "unknown", neuralTheme.palette);
          if (hasFocus && !focusSet.has(node.id)) {
            return `${color}20`; // Very dim
          }
          return color;
        }}
        nodeOpacity={neuralTheme.nodeOpacity}
        linkColor={() => `rgba(100, 116, 139, ${neuralTheme.edgeOpacity})`}
        linkWidth={neuralTheme.edgeWidth}
        linkOpacity={(link: any) => {
          if (!hasFocus) return neuralTheme.edgeOpacity;
          const src = typeof link.source === "object" ? link.source.id : link.source;
          const tgt = typeof link.target === "object" ? link.target.id : link.target;
          return focusSet.has(src) && focusSet.has(tgt)
            ? neuralTheme.edgeOpacity
            : neuralTheme.focus.dimOpacity;
        }}
        nodeLabel={(node: any) =>
          `<div style="background:#1e293b;padding:8px 12px;border-radius:6px;border:1px solid #374151;">
            <strong style="color:#e2e8f0;">${node.name}</strong><br/>
            <span style="color:#94a3b8;font-size:12px;">${node.type}</span>
            ${node.description ? `<br/><span style="color:#64748b;font-size:11px;">${node.description.slice(0, 100)}</span>` : ""}
          </div>`
        }
        onNodeClick={(node: any) => onNodeClick?.(node)}
        onBackgroundClick={handleBackgroundClick}
      />
      {hasFocus && (
        <GraphFocusBadge
          focused={focusedNodeIds.length}
          total={nodes.length}
        />
      )}
    </div>
  );
}
```

- [ ] **Step 3: Write GraphFocusBadge component**

```typescript
// eos-oracle/frontend/src/components/GraphFocusBadge.tsx
export default function GraphFocusBadge({
  focused,
  total,
}: {
  focused: number;
  total: number;
}) {
  return (
    <div className="absolute bottom-4 left-4 px-3 py-1.5 bg-[#1e293b] border border-[#22d3ee]/30 rounded-md text-sm text-[#22d3ee]/80">
      ⟐ Focused: {focused} of {total} nodes
    </div>
  );
}
```

- [ ] **Step 4: Test graph renders with mock data**

Temporarily hardcode mock nodes/edges in page.tsx to verify the 3D graph renders with the neural theme.

- [ ] **Step 5: Commit**

```bash
git add eos-oracle/frontend/src/components/Graph3D.tsx \
       eos-oracle/frontend/src/components/GraphFocusBadge.tsx \
       eos-oracle/frontend/src/hooks/useGraphData.ts
git commit -m "feat(eos-oracle): add 3D graph visualization with neural theme and focus behavior"
```

---

## Task 7: Chat Panel Components

**Files:**
- Create: `eos-oracle/frontend/src/components/ChatPanel.tsx`
- Create: `eos-oracle/frontend/src/components/ChatInput.tsx`
- Create: `eos-oracle/frontend/src/components/ChatMessage.tsx`
- Create: `eos-oracle/frontend/src/components/ContextChip.tsx`
- Create: `eos-oracle/frontend/src/components/KBSelector.tsx`
- Create: `eos-oracle/frontend/src/components/TraversalStats.tsx`
- Create: `eos-oracle/frontend/src/hooks/useChat.ts`

- [ ] **Step 1: Write useChat hook**

```typescript
// eos-oracle/frontend/src/hooks/useChat.ts
"use client";
import { useState, useCallback } from "react";
import { api } from "@/lib/api";
import { ChatMessage, ContextDoc } from "@/lib/types";

export function useChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [contextDocs, setContextDocs] = useState<ContextDoc[]>([]);
  const [selectedKBs, setSelectedKBs] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const sendMessage = useCallback(
    async (question: string) => {
      const userMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "user",
        content: question,
      };
      setMessages((prev) => [...prev, userMsg]);
      setLoading(true);

      try {
        const result = await api.chat(question, contextDocs, selectedKBs);
        const assistantMsg: ChatMessage = {
          id: crypto.randomUUID(),
          role: "assistant",
          content: result.response,
          referenced_nodes: result.referenced_nodes,
          traversal_stats: result.traversal_stats,
        };
        setMessages((prev) => [...prev, assistantMsg]);
        return result.referenced_nodes;
      } catch (err) {
        const errorMsg: ChatMessage = {
          id: crypto.randomUUID(),
          role: "assistant",
          content: "Sorry, something went wrong. Please try again.",
        };
        setMessages((prev) => [...prev, errorMsg]);
        return [];
      } finally {
        setLoading(false);
      }
    },
    [contextDocs, selectedKBs]
  );

  const addContextDoc = useCallback((doc: ContextDoc) => {
    setContextDocs((prev) => [...prev, doc]);
  }, []);

  const removeContextDoc = useCallback((name: string) => {
    setContextDocs((prev) => prev.filter((d) => d.name !== name));
  }, []);

  return {
    messages,
    contextDocs,
    selectedKBs,
    setSelectedKBs,
    loading,
    sendMessage,
    addContextDoc,
    removeContextDoc,
  };
}
```

- [ ] **Step 2: Write ContextChip component**

```typescript
// eos-oracle/frontend/src/components/ContextChip.tsx
interface ContextChipProps {
  name: string;
  onRemove: () => void;
}

export default function ContextChip({ name, onRemove }: ContextChipProps) {
  return (
    <div className="flex items-center gap-2 px-3 py-1.5 bg-[#1e293b] border border-[#374151] rounded-lg text-sm">
      <div className="w-2.5 h-4 rounded-sm bg-[#f59e0b]/70" />
      <span className="text-[#e2e8f0]">{name}</span>
      <span className="text-[#64748b] text-xs">context only</span>
      <button
        onClick={onRemove}
        className="ml-1 text-[#475569] hover:text-[#94a3b8] transition-colors"
      >
        ×
      </button>
    </div>
  );
}
```

- [ ] **Step 3: Write TraversalStats component**

```typescript
// eos-oracle/frontend/src/components/TraversalStats.tsx
import { TraversalStats as Stats } from "@/lib/types";

export default function TraversalStats({ stats }: { stats: Stats }) {
  return (
    <div className="px-3 py-1.5 bg-[#1e293b]/50 rounded text-xs text-[#475569]">
      Graph traversal: {stats.hops} hops · {stats.nodes} nodes · {stats.edges} edges
    </div>
  );
}
```

- [ ] **Step 4: Write ChatMessage component**

```typescript
// eos-oracle/frontend/src/components/ChatMessage.tsx
import { ChatMessage as MessageType } from "@/lib/types";
import TraversalStats from "./TraversalStats";

interface ChatMessageProps {
  message: MessageType;
  onNodeClick?: (nodeId: string) => void;
}

export default function ChatMessage({ message, onNodeClick }: ChatMessageProps) {
  if (message.role === "user") {
    return (
      <div className="flex justify-start">
        <div className="max-w-[85%] px-4 py-3 bg-[#1e293b] rounded-xl text-[#e2e8f0] text-sm">
          {message.content}
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-start">
      <div className="max-w-[95%] space-y-2">
        <div className="px-4 py-3 bg-[#0a0a1a] border border-[#1e293b] rounded-xl">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-2.5 h-2.5 rounded-full bg-[#22d3ee]/60" />
            <span className="text-sm font-semibold text-[#e2e8f0]">Oracle</span>
          </div>
          <div className="text-sm text-[#cbd5e1] whitespace-pre-wrap leading-relaxed">
            {message.content}
          </div>
        </div>
        {message.traversal_stats && (
          <TraversalStats stats={message.traversal_stats} />
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 5: Write KBSelector component**

```typescript
// eos-oracle/frontend/src/components/KBSelector.tsx
"use client";
import { KnowledgeBase } from "@/lib/types";

interface KBSelectorProps {
  knowledgeBases: KnowledgeBase[];
  selected: string[];
  onChange: (selected: string[]) => void;
}

export default function KBSelector({ knowledgeBases, selected, onChange }: KBSelectorProps) {
  const toggle = (datasetName: string) => {
    if (selected.includes(datasetName)) {
      onChange(selected.filter((s) => s !== datasetName));
    } else {
      onChange([...selected, datasetName]);
    }
  };

  if (knowledgeBases.length <= 1) return null;

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="text-xs text-[#475569]">KBs:</span>
      {knowledgeBases.map((kb) => (
        <button
          key={kb.dataset_name}
          onClick={() => toggle(kb.dataset_name)}
          className={`px-2.5 py-1 rounded-full text-xs transition-colors ${
            selected.includes(kb.dataset_name)
              ? "bg-[#7c3aed]/80 text-white"
              : "bg-[#1e293b] text-[#94a3b8] hover:bg-[#374151]"
          }`}
        >
          {kb.name}
        </button>
      ))}
    </div>
  );
}
```

- [ ] **Step 6: Write ChatInput component with + button**

```typescript
// eos-oracle/frontend/src/components/ChatInput.tsx
"use client";
import { useState, useRef } from "react";
import { api } from "@/lib/api";
import { ContextDoc } from "@/lib/types";

interface ChatInputProps {
  onSend: (message: string) => void;
  onAddContext: (doc: ContextDoc) => void;
  loading: boolean;
}

export default function ChatInput({ onSend, onAddContext, loading }: ChatInputProps) {
  const [input, setInput] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const handleSend = () => {
    if (!input.trim() || loading) return;
    onSend(input.trim());
    setInput("");
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const result = await api.extractContext(file);
      onAddContext(result);
    } catch (err) {
      console.error("Failed to extract context:", err);
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <div className="flex items-center gap-2 px-3 py-2 bg-[#1e293b] border border-[#374151] rounded-xl">
      <button
        onClick={() => fileRef.current?.click()}
        className="w-8 h-8 flex items-center justify-center rounded-full border border-[#475569] text-[#94a3b8] hover:bg-[#374151] transition-colors text-lg"
      >
        +
      </button>
      <input
        ref={fileRef}
        type="file"
        className="hidden"
        accept=".pdf,.docx,.txt,.csv"
        onChange={handleFileSelect}
      />
      <input
        type="text"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && handleSend()}
        placeholder="Ask about your knowledge..."
        className="flex-1 bg-transparent text-[#e2e8f0] placeholder-[#475569] text-sm outline-none"
        disabled={loading}
      />
      <button
        onClick={handleSend}
        disabled={loading || !input.trim()}
        className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#7c3aed]/85 text-white disabled:opacity-40 transition-opacity text-sm"
      >
        ↑
      </button>
    </div>
  );
}
```

- [ ] **Step 7: Write ChatPanel — assembles all chat components**

```typescript
// eos-oracle/frontend/src/components/ChatPanel.tsx
"use client";
import { useEffect, useRef } from "react";
import { useChat } from "@/hooks/useChat";
import ChatMessage from "./ChatMessage";
import ChatInput from "./ChatInput";
import ContextChip from "./ContextChip";
import KBSelector from "./KBSelector";
import { KnowledgeBase } from "@/lib/types";

interface ChatPanelProps {
  knowledgeBases: KnowledgeBase[];
  onFocusNodes: (nodeIds: string[]) => void;
}

export default function ChatPanel({ knowledgeBases, onFocusNodes }: ChatPanelProps) {
  const {
    messages,
    contextDocs,
    selectedKBs,
    setSelectedKBs,
    loading,
    sendMessage,
    addContextDoc,
    removeContextDoc,
  } = useChat();
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  const handleSend = async (question: string) => {
    const referencedNodes = await sendMessage(question);
    if (referencedNodes && referencedNodes.length > 0) {
      onFocusNodes(referencedNodes);
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#0f0f1e]">
      {/* Header */}
      <div className="px-4 py-3 bg-[#111827] border-b border-[#1e293b]">
        <h2 className="text-sm font-bold text-[#e2e8f0]">Chat</h2>
      </div>

      {/* KB Selector */}
      {knowledgeBases.length > 1 && (
        <div className="px-4 py-2 border-b border-[#1e293b]/50">
          <KBSelector
            knowledgeBases={knowledgeBases}
            selected={selectedKBs}
            onChange={setSelectedKBs}
          />
        </div>
      )}

      {/* Context doc chips */}
      {contextDocs.length > 0 && (
        <div className="px-4 py-2 space-y-1 border-b border-[#1e293b]/50">
          {contextDocs.map((doc) => (
            <ContextChip
              key={doc.name}
              name={doc.name}
              onRemove={() => removeContextDoc(doc.name)}
            />
          ))}
        </div>
      )}

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.length === 0 && (
          <div className="flex items-center justify-center h-full text-[#475569] text-sm">
            Ask a question to explore the knowledge graph
          </div>
        )}
        {messages.map((msg) => (
          <ChatMessage key={msg.id} message={msg} />
        ))}
        {loading && (
          <div className="flex items-center gap-2 text-[#475569] text-sm">
            <div className="w-2 h-2 rounded-full bg-[#22d3ee] animate-pulse" />
            Searching knowledge graph...
          </div>
        )}
      </div>

      {/* Input */}
      <div className="px-4 py-3 border-t border-[#1e293b]">
        <ChatInput
          onSend={handleSend}
          onAddContext={addContextDoc}
          loading={loading}
        />
      </div>
    </div>
  );
}
```

- [ ] **Step 8: Commit**

```bash
git add eos-oracle/frontend/src/components/ eos-oracle/frontend/src/hooks/useChat.ts
git commit -m "feat(eos-oracle): add chat panel with context docs, KB selector, and traversal stats"
```

---

## Task 8: Main Page — Split Panel Layout

**Files:**
- Create: `eos-oracle/frontend/src/components/NavBar.tsx`
- Modify: `eos-oracle/frontend/src/app/layout.tsx`
- Modify: `eos-oracle/frontend/src/app/page.tsx`
- Create: `eos-oracle/frontend/src/hooks/useConfig.ts`

- [ ] **Step 1: Write useConfig hook**

```typescript
// eos-oracle/frontend/src/hooks/useConfig.ts
"use client";
import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api";
import { KnowledgeBase, AppConfig } from "@/lib/types";

export function useConfig() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [knowledgeBases, setKnowledgeBases] = useState<KnowledgeBase[]>([]);
  const [appTitle, setAppTitle] = useState("Knowledge Oracle");

  const refresh = useCallback(async () => {
    try {
      const [cfg, kbs] = await Promise.all([
        api.getConfig(),
        api.getKnowledgeBases(),
      ]);
      setConfig(cfg);
      setKnowledgeBases(kbs);
      // Derive title from first active KB
      const activeKB = cfg.active_knowledge_bases?.[0];
      if (activeKB && cfg.knowledge_bases[activeKB]) {
        setAppTitle(cfg.knowledge_bases[activeKB].name);
      }
    } catch (err) {
      console.error("Failed to load config:", err);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { config, knowledgeBases, appTitle, refresh };
}
```

- [ ] **Step 2: Write NavBar component**

```typescript
// eos-oracle/frontend/src/components/NavBar.tsx
import Link from "next/link";

interface NavBarProps {
  title: string;
}

export default function NavBar({ title }: NavBarProps) {
  return (
    <nav className="flex items-center justify-between px-5 h-11 bg-[#111827] border-b border-[#1e293b]">
      <div className="flex items-center gap-3">
        <div className="w-3.5 h-3.5 rounded-full bg-[#22d3ee]/80" />
        <span className="font-bold text-[#e2e8f0] text-sm">{title}</span>
      </div>
      <div className="flex items-center gap-3">
        <Link
          href="/"
          className="px-3 py-1 text-sm text-[#94a3b8] hover:text-[#e2e8f0] transition-colors"
        >
          Knowledge Graph
        </Link>
        <Link
          href="/admin"
          className="px-3 py-1.5 text-sm text-[#94a3b8] bg-[#1e293b] border border-[#374151] rounded hover:bg-[#374151] transition-colors"
        >
          Admin
        </Link>
      </div>
    </nav>
  );
}
```

- [ ] **Step 3: Write layout.tsx**

```typescript
// eos-oracle/frontend/src/app/layout.tsx
import "./globals.css";
import { Inter } from "next/font/google";

const inter = Inter({ subsets: ["latin"] });

export const metadata = {
  title: "Knowledge Oracle",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className={`${inter.className} bg-[#0a0a1a] text-[#e2e8f0]`}>
        {children}
      </body>
    </html>
  );
}
```

- [ ] **Step 4: Write page.tsx — main split-panel view**

```typescript
// eos-oracle/frontend/src/app/page.tsx
"use client";
import { useState } from "react";
import NavBar from "@/components/NavBar";
import Graph3D from "@/components/Graph3D";
import ChatPanel from "@/components/ChatPanel";
import { useGraphData } from "@/hooks/useGraphData";
import { useConfig } from "@/hooks/useConfig";

export default function Home() {
  const { data, loading, refresh } = useGraphData();
  const { knowledgeBases, appTitle } = useConfig();
  const [focusedNodeIds, setFocusedNodeIds] = useState<string[]>([]);

  return (
    <div className="flex flex-col h-screen">
      <NavBar title={appTitle} />
      <div className="flex flex-1 overflow-hidden">
        {/* Graph — left 60% */}
        <div className="w-[60%] h-full relative">
          {loading ? (
            <div className="flex items-center justify-center h-full text-[#475569]">
              Loading graph...
            </div>
          ) : (
            <Graph3D
              nodes={data.nodes}
              edges={data.edges}
              focusedNodeIds={focusedNodeIds}
              onNodeClick={(node) => setFocusedNodeIds([node.id])}
            />
          )}
        </div>
        {/* Divider */}
        <div className="w-px bg-[#1e293b]" />
        {/* Chat — right 40% */}
        <div className="w-[40%] h-full">
          <ChatPanel
            knowledgeBases={knowledgeBases}
            onFocusNodes={setFocusedNodeIds}
          />
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 5: Test the full split-panel layout**

Start both backend and frontend:
```bash
# Terminal 1
cd eos-oracle/backend && python -m uvicorn main:app --reload --port 8080

# Terminal 2
cd eos-oracle/frontend && npm run dev
```

Visit http://localhost:3000 — should see split panel with graph on left, chat on right.

- [ ] **Step 6: Commit**

```bash
git add eos-oracle/frontend/src/
git commit -m "feat(eos-oracle): implement main split-panel layout with graph and chat"
```

---

## Task 9: Admin Panel

**Files:**
- Create: `eos-oracle/frontend/src/app/admin/page.tsx`
- Create: `eos-oracle/frontend/src/components/AdminConfig.tsx`
- Create: `eos-oracle/frontend/src/components/AdminDocuments.tsx`
- Create: `eos-oracle/frontend/src/components/AdminKBList.tsx`

- [ ] **Step 1: Write AdminConfig — system prompt editor + app title**

```typescript
// eos-oracle/frontend/src/components/AdminConfig.tsx
"use client";
import { useState, useEffect } from "react";
import { api } from "@/lib/api";
import { KnowledgeBase } from "@/lib/types";

interface AdminConfigProps {
  kb: KnowledgeBase;
  onSaved: () => void;
}

export default function AdminConfig({ kb, onSaved }: AdminConfigProps) {
  const [name, setName] = useState(kb.name);
  const [prompt, setPrompt] = useState(kb.system_prompt);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(kb.name);
    setPrompt(kb.system_prompt);
  }, [kb]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.updateKB(kb.dataset_name, {
        dataset_name: kb.dataset_name,
        name,
        system_prompt: prompt,
      });
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs text-[#94a3b8] mb-1 uppercase tracking-wider">
          App Title
        </label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full px-3 py-2 bg-[#0a0a1a] border border-[#374151] rounded-lg text-[#e2e8f0] text-sm focus:border-[#7c3aed] outline-none"
        />
      </div>
      <div>
        <label className="block text-xs text-[#94a3b8] mb-1 uppercase tracking-wider">
          System Prompt
        </label>
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={8}
          className="w-full px-3 py-2 bg-[#0a0a1a] border border-[#374151] rounded-lg text-[#e2e8f0] text-sm focus:border-[#7c3aed] outline-none resize-y"
        />
      </div>
      <button
        onClick={handleSave}
        disabled={saving}
        className="px-4 py-2 bg-[#7c3aed] text-white text-sm rounded-lg hover:bg-[#6d28d9] disabled:opacity-50 transition-colors"
      >
        {saving ? "Saving..." : "Save Changes"}
      </button>
    </div>
  );
}
```

- [ ] **Step 2: Write AdminDocuments — doc table + upload dropzone**

```typescript
// eos-oracle/frontend/src/components/AdminDocuments.tsx
"use client";
import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api";

interface AdminDocumentsProps {
  datasetName: string;
}

export default function AdminDocuments({ datasetName }: AdminDocumentsProps) {
  const [docs, setDocs] = useState<any[]>([]);
  const [uploading, setUploading] = useState(false);
  const [rebuilding, setRebuilding] = useState(false);

  const refresh = useCallback(async () => {
    const result = await api.getDocuments();
    setDocs(result);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      await api.uploadDocument(file, datasetName);
      await refresh();
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: string) => {
    await api.deleteDocument(id);
    await refresh();
  };

  const handleRebuild = async () => {
    setRebuilding(true);
    try {
      await api.rebuildGraph(datasetName);
    } finally {
      setRebuilding(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Upload */}
      <div className="flex items-center gap-3">
        <label className="px-4 py-2 bg-[#7c3aed] text-white text-sm rounded-lg hover:bg-[#6d28d9] cursor-pointer transition-colors">
          {uploading ? "Uploading..." : "Upload Document"}
          <input
            type="file"
            className="hidden"
            accept=".pdf,.docx,.txt,.csv"
            onChange={handleUpload}
            disabled={uploading}
          />
        </label>
        <button
          onClick={handleRebuild}
          disabled={rebuilding}
          className="px-4 py-2 bg-[#1e293b] text-[#94a3b8] text-sm rounded-lg border border-[#374151] hover:bg-[#374151] disabled:opacity-50 transition-colors"
        >
          {rebuilding ? "Rebuilding..." : "Rebuild Graph"}
        </button>
      </div>

      {/* Document list */}
      <div className="border border-[#374151] rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-[#111827]">
            <tr>
              <th className="px-4 py-2 text-left text-[#94a3b8] font-normal">Name</th>
              <th className="px-4 py-2 text-left text-[#94a3b8] font-normal">Dataset</th>
              <th className="px-4 py-2 text-right text-[#94a3b8] font-normal">Actions</th>
            </tr>
          </thead>
          <tbody>
            {docs.map((doc) => (
              <tr key={doc.id} className="border-t border-[#1e293b]">
                <td className="px-4 py-2 text-[#e2e8f0]">{doc.name}</td>
                <td className="px-4 py-2 text-[#64748b]">{datasetName}</td>
                <td className="px-4 py-2 text-right">
                  <button
                    onClick={() => handleDelete(doc.id)}
                    className="text-[#ef4444]/70 hover:text-[#ef4444] text-xs transition-colors"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {docs.length === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-6 text-center text-[#475569]">
                  No documents ingested yet
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Write AdminKBList — multi-KB management**

```typescript
// eos-oracle/frontend/src/components/AdminKBList.tsx
"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { KnowledgeBase } from "@/lib/types";

interface AdminKBListProps {
  knowledgeBases: KnowledgeBase[];
  activeKB: string;
  onSelect: (datasetName: string) => void;
  onRefresh: () => void;
}

export default function AdminKBList({
  knowledgeBases,
  activeKB,
  onSelect,
  onRefresh,
}: AdminKBListProps) {
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDataset, setNewDataset] = useState("");

  const handleCreate = async () => {
    if (!newName || !newDataset) return;
    await api.createKB({
      dataset_name: newDataset,
      name: newName,
      system_prompt: "You are a knowledgeable assistant. Use the knowledge graph to provide detailed, relationship-aware answers.",
    });
    setShowCreate(false);
    setNewName("");
    setNewDataset("");
    onRefresh();
  };

  const handleDelete = async (datasetName: string) => {
    await api.deleteKB(datasetName);
    onRefresh();
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-xs text-[#94a3b8] uppercase tracking-wider">Knowledge Bases</h3>
        <button
          onClick={() => setShowCreate(!showCreate)}
          className="text-xs text-[#7c3aed] hover:text-[#a78bfa] transition-colors"
        >
          + New
        </button>
      </div>

      {showCreate && (
        <div className="p-3 bg-[#0a0a1a] border border-[#374151] rounded-lg space-y-2">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Display name (e.g., EOS Oracle)"
            className="w-full px-2 py-1.5 bg-[#1e293b] border border-[#374151] rounded text-sm text-[#e2e8f0] outline-none"
          />
          <input
            value={newDataset}
            onChange={(e) => setNewDataset(e.target.value)}
            placeholder="Dataset key (e.g., eos_knowledge)"
            className="w-full px-2 py-1.5 bg-[#1e293b] border border-[#374151] rounded text-sm text-[#e2e8f0] outline-none"
          />
          <button
            onClick={handleCreate}
            className="px-3 py-1.5 bg-[#7c3aed] text-white text-xs rounded hover:bg-[#6d28d9] transition-colors"
          >
            Create
          </button>
        </div>
      )}

      {knowledgeBases.map((kb) => (
        <button
          key={kb.dataset_name}
          onClick={() => onSelect(kb.dataset_name)}
          className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-colors ${
            activeKB === kb.dataset_name
              ? "bg-[#7c3aed]/20 border border-[#7c3aed]/40 text-[#e2e8f0]"
              : "bg-[#1e293b] border border-[#374151] text-[#94a3b8] hover:bg-[#374151]"
          }`}
        >
          <span>{kb.name}</span>
          {knowledgeBases.length > 1 && (
            <span
              onClick={(e) => {
                e.stopPropagation();
                handleDelete(kb.dataset_name);
              }}
              className="text-xs text-[#ef4444]/50 hover:text-[#ef4444] transition-colors"
            >
              ×
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
```

- [ ] **Step 4: Write admin/page.tsx — assembles admin components**

```typescript
// eos-oracle/frontend/src/app/admin/page.tsx
"use client";
import { useState } from "react";
import NavBar from "@/components/NavBar";
import AdminConfig from "@/components/AdminConfig";
import AdminDocuments from "@/components/AdminDocuments";
import AdminKBList from "@/components/AdminKBList";
import { useConfig } from "@/hooks/useConfig";

export default function AdminPage() {
  const { knowledgeBases, appTitle, refresh } = useConfig();
  const [activeKB, setActiveKB] = useState<string>("eos_knowledge");

  const currentKB = knowledgeBases.find((kb) => kb.dataset_name === activeKB) || knowledgeBases[0];

  return (
    <div className="flex flex-col h-screen">
      <NavBar title={appTitle} />
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar — KB list */}
        <div className="w-64 p-4 bg-[#0f172a] border-r border-[#1e293b] overflow-y-auto">
          <AdminKBList
            knowledgeBases={knowledgeBases}
            activeKB={activeKB}
            onSelect={setActiveKB}
            onRefresh={refresh}
          />
        </div>

        {/* Main content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-8">
          {currentKB ? (
            <>
              <section>
                <h2 className="text-lg font-semibold text-[#e2e8f0] mb-4">Configuration</h2>
                <AdminConfig kb={currentKB} onSaved={refresh} />
              </section>
              <section>
                <h2 className="text-lg font-semibold text-[#e2e8f0] mb-4">Documents</h2>
                <AdminDocuments datasetName={activeKB} />
              </section>
            </>
          ) : (
            <div className="text-[#475569]">No knowledge base selected</div>
          )}
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 5: Test admin panel**

Visit http://localhost:3000/admin — should show KB sidebar, config editor, and document table.

- [ ] **Step 6: Commit**

```bash
git add eos-oracle/frontend/src/
git commit -m "feat(eos-oracle): add admin panel with KB management, system prompt editor, and document CRUD"
```

---

## Task 10: EOS Book Ingestion + End-to-End Test

**Files:**
- Create: `eos-oracle/ingest_eos.py` — one-time script to ingest EOS books

- [ ] **Step 1: Write ingestion script**

```python
# eos-oracle/ingest_eos.py
"""One-time script to ingest EOS books into the knowledge graph."""
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))
import cognee

EOS_BOOKS_DIR = Path.home() / "Documents" / "3 Resources" / "Books" / "EOS"
DATASET_NAME = "eos_knowledge"


async def main():
    print(f"Looking for books in: {EOS_BOOKS_DIR}")

    if not EOS_BOOKS_DIR.exists():
        print(f"ERROR: Directory not found: {EOS_BOOKS_DIR}")
        return

    pdfs = list(EOS_BOOKS_DIR.glob("*.pdf"))
    print(f"Found {len(pdfs)} PDFs:")
    for p in pdfs:
        print(f"  - {p.name}")

    print(f"\nIngesting into dataset: {DATASET_NAME}")
    for i, pdf in enumerate(pdfs, 1):
        print(f"\n[{i}/{len(pdfs)}] Adding: {pdf.name}")
        await cognee.add(str(pdf), dataset_name=DATASET_NAME)

    print("\nRunning cognify to build knowledge graph...")
    await cognee.cognify(datasets=[DATASET_NAME])

    # Report stats
    from cognee.infrastructure.databases.graph import get_graph_engine
    graph_engine = await get_graph_engine()
    nodes, edges = await graph_engine.get_graph_data()
    print(f"\nDone! Knowledge graph has {len(nodes)} nodes and {len(edges)} edges.")


if __name__ == "__main__":
    asyncio.run(main())
```

- [ ] **Step 2: Run the ingestion** (this will take several minutes for 5 books)

```bash
cd eos-oracle
python ingest_eos.py
```

Expected: Hundreds of nodes and edges extracted from 5 EOS books.

- [ ] **Step 3: End-to-end test — start backend and frontend**

```bash
# Terminal 1
cd eos-oracle/backend && python -m uvicorn main:app --reload --port 8080

# Terminal 2
cd eos-oracle/frontend && npm run dev
```

Visit http://localhost:3000 and verify:
1. Graph loads with hundreds of nodes in neural theme
2. 3D rotation/zoom works
3. Hover shows node tooltips
4. Chat responds with graph-backed answers
5. Graph focuses on referenced nodes after chat response
6. + button in chat allows attaching context docs
7. Admin panel shows EOS knowledge base and ingested documents

- [ ] **Step 4: Commit**

```bash
git add eos-oracle/
git commit -m "feat(eos-oracle): add book ingestion script and complete end-to-end integration"
```

---

## Task 11: README and .gitignore

**Files:**
- Create: `eos-oracle/README.md`
- Create: `eos-oracle/.gitignore`

- [ ] **Step 1: Write .gitignore**

```
# eos-oracle/.gitignore
backend/oracle_config.json
backend/__pycache__/
backend/services/__pycache__/
backend/routers/__pycache__/
frontend/node_modules/
frontend/.next/
```

- [ ] **Step 2: Write README.md**

```markdown
# Knowledge Oracle

A polished web app that builds a knowledge graph from books/documents
and provides graph-backed chat with 3D neural network visualization.

## Quick Start

### 1. Ingest books

```bash
python ingest_eos.py
```

### 2. Start backend

```bash
cd backend
python -m uvicorn main:app --reload --port 8080
```

### 3. Start frontend

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:3000

## Configuration

All configuration is managed through the Admin panel at `/admin`:
- **System Prompt** — controls the AI persona
- **App Title** — displayed in the nav bar
- **Documents** — upload/delete documents from the knowledge graph
- **Knowledge Bases** — create multiple isolated knowledge graphs

## Federated Knowledge Graphs

Create multiple knowledge bases in Admin, then select which ones to
query in the chat panel. The AI draws relationships across KGs without
merging them.
```

- [ ] **Step 3: Commit**

```bash
git add eos-oracle/.gitignore eos-oracle/README.md
git commit -m "docs(eos-oracle): add README and gitignore"
```
