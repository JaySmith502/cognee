import sys
from pathlib import Path
from fastapi import FastAPI, Request
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import Response

sys.path.insert(0, str(Path(__file__).parent.parent.parent))

from config import get_app_title
from routers import graph, chat, documents, config_router, knowledge_bases, context

app = FastAPI(title="EOS Oracle API")


class ForceCORSMiddleware(BaseHTTPMiddleware):
    """Force CORS headers on every response, overriding any other middleware."""

    async def dispatch(self, request: Request, call_next):
        if request.method == "OPTIONS":
            return Response(
                status_code=200,
                headers={
                    "Access-Control-Allow-Origin": "*",
                    "Access-Control-Allow-Methods": "*",
                    "Access-Control-Allow-Headers": "*",
                },
            )
        response = await call_next(request)
        response.headers["Access-Control-Allow-Origin"] = "*"
        response.headers["Access-Control-Allow-Methods"] = "*"
        response.headers["Access-Control-Allow-Headers"] = "*"
        # Remove conflicting credential header if cognee set it
        if "access-control-allow-credentials" in response.headers:
            del response.headers["access-control-allow-credentials"]
        return response


app.add_middleware(ForceCORSMiddleware)

app.include_router(graph.router)
app.include_router(chat.router)
app.include_router(documents.router)
app.include_router(config_router.router)
app.include_router(knowledge_bases.router)
app.include_router(context.router)


@app.get("/api/health")
async def health():
    return {"status": "ok", "title": get_app_title()}
