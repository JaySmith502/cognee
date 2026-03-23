# Knowledge Oracle

A polished web app that builds a knowledge graph from books/documents
and provides graph-backed chat with 3D neural network visualization.

## Quick Start

All commands run from the **project root** (`cognee/`), not from `eos-oracle/`.

### 1. Ingest books

```bash
uv run python eos-oracle/ingest_eos.py
```

This scans `~/Documents/3 Resources/Books/EOS/` for PDFs and builds the knowledge graph. Takes several minutes for 5 books.

### 2. Start backend

```bash
cd eos-oracle/backend
uv run python -m uvicorn main:app --reload --port 8080
```

API available at http://localhost:8080 (Swagger docs at http://localhost:8080/docs)

### 3. Start frontend

```bash
cd eos-oracle/frontend
npm install   # first time only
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
