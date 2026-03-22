import sys
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

sys.path.insert(0, str(Path(__file__).parent.parent.parent))

from config import get_app_title
from routers import graph, chat, documents, config_router, knowledge_bases, context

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
app.include_router(context.router)


@app.get("/api/health")
async def health():
    return {"status": "ok", "title": get_app_title()}
