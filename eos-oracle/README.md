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
