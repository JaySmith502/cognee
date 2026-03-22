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
