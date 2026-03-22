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
