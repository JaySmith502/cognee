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
