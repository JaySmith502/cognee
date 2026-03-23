from fastapi import APIRouter, UploadFile, File, Form
from services.cognee_service import add_document, run_cognify, list_datasets, delete_dataset
from services.file_service import save_upload
from services.stats_service import update_last_cognify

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
    await update_last_cognify(dataset_name)
    return {"status": "ingested", "filename": file.filename, "dataset_name": dataset_name}


@router.delete("/{dataset_id}")
async def delete_document(dataset_id: str):
    """Delete a dataset."""
    return await delete_dataset(dataset_id)


@router.post("/rebuild")
async def rebuild(dataset_name: str = Form("eos_knowledge")):
    """Re-run cognify on a dataset."""
    result = await run_cognify(dataset_name)
    await update_last_cognify(dataset_name)
    return result
