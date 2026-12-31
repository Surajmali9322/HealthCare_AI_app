
import hashlib
import json
from pathlib import Path
from typing import Optional

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    UploadFile,
)
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.config import settings
from app.database.connection import get_db
from app.models import Document, User
from app.models.knowledge_graph import DocumentChunk
from app.schemas.document import (
    DocumentChunkResponse,
    DocumentCreate,
    DocumentResponse,
    DocumentUploadResponse,
)
from app.services.auth_service import (
    ensure_patient_access,
    get_current_user,
    get_permitted_patient_ids,
)
from app.services.pdf_service import (
    ingest_pdf_document,
    retrieve_relevant_chunks,
    save_uploaded_pdf_bytes,
)

router = APIRouter()


def _sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _find_duplicate_document(
    db: Session,
    patient_id: int,
    file_hash: str,
) -> Optional[Document]:
    existing_docs = (
        db.query(Document)
        .filter(Document.patient_id == patient_id)
        .order_by(Document.id.asc())
        .all()
    )
    for doc in existing_docs:
        if doc.source_metadata:
            try:
                meta = json.loads(doc.source_metadata)
                if meta.get("sha256") == file_hash:
                    return doc
            except Exception:
                pass
        try:
            doc_path = Path(doc.file_path)
            if doc_path.is_file() and _sha256_bytes(doc_path.read_bytes()) == file_hash:
                return doc
        except Exception:
            pass
    return None


# 1. Get all permitted documents
@router.get("/", response_model=list[DocumentResponse])
def get_documents(
    patient_id: Optional[int] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if patient_id is not None:
        ensure_patient_access(db, current_user, patient_id)
        return (
            db.query(Document)
            .filter(Document.patient_id == patient_id)
            .order_by(Document.id.desc())
            .all()
        )

    permitted_ids = get_permitted_patient_ids(db, current_user)

    if not permitted_ids:
        return []

    return (
        db.query(Document)
        .filter(Document.patient_id.in_(permitted_ids))
        .order_by(Document.id.desc())
        .all()
    )


@router.get("/search")
def search_documents(
    q: str = Query(..., min_length=2),
    patient_id: Optional[int] = Query(default=None),
    document_id: Optional[int] = Query(default=None),
    top_k: int = Query(default=5, ge=1, le=20),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if patient_id is not None:
        ensure_patient_access(db, current_user, patient_id)
        permitted_ids = [patient_id]
    else:
        permitted_ids = get_permitted_patient_ids(db, current_user)

    if document_id is not None:
        document = (
            db.query(Document)
            .filter(Document.id == document_id)
            .first()
        )
        if document is None:
            raise HTTPException(
                status_code=404,
                detail="Document not found",
            )
        ensure_patient_access(db, current_user, document.patient_id)
        permitted_ids = [document.patient_id]

    try:
        results = retrieve_relevant_chunks(
            db=db,
            query=q.strip(),
            permitted_patient_ids=permitted_ids,
            top_k=top_k,
            include_shared_library=(document_id is None),
            selected_document_id=document_id,
        )
    except RuntimeError as exc:
        raise HTTPException(
            status_code=503,
            detail=str(exc),
        ) from exc

    return {
        "query": q.strip(),
        "count": len(results),
        "results": results,
    }


# 2. Get document details
@router.get("/{document_id}", response_model=DocumentResponse)
def get_document_by_id(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    document = (
        db.query(Document)
        .filter(Document.id == document_id)
        .first()
    )

    if document is None:
        raise HTTPException(
            status_code=404,
            detail="Document not found",
        )

    ensure_patient_access(db, current_user, document.patient_id)

    return document


# 3. Open / View actual PDF file
@router.get("/{document_id}/file")
def open_document_file(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    document = (
        db.query(Document)
        .filter(Document.id == document_id)
        .first()
    )

    if document is None:
        raise HTTPException(
            status_code=404,
            detail="Document not found",
        )

    # Check patient permission
    ensure_patient_access(db, current_user, document.patient_id)

    if document.file_type.lower() != "pdf":
        raise HTTPException(
            status_code=400,
            detail="Only PDF files can be opened.",
        )

    upload_root = Path(settings.UPLOAD_DIR).resolve()
    file_path = Path(document.file_path).resolve()

    if not file_path.is_relative_to(upload_root):
        raise HTTPException(
            status_code=403,
            detail="Access denied: invalid document path.",
        )

    if not file_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="PDF file not found on server.",
        )

    return FileResponse(
        path=str(file_path),
        media_type="application/pdf",
        filename=Path(document.file_name).name,
        content_disposition_type="inline",
    )


# 4. Get extracted PDF chunks
@router.get(
    "/{document_id}/chunks",
    response_model=list[DocumentChunkResponse],
)
def get_document_chunks(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    document = (
        db.query(Document)
        .filter(Document.id == document_id)
        .first()
    )

    if document is None:
        raise HTTPException(
            status_code=404,
            detail="Document not found",
        )

    ensure_patient_access(db, current_user, document.patient_id)

    return (
        db.query(DocumentChunk)
        .filter(DocumentChunk.document_id == document_id)
        .order_by(DocumentChunk.chunk_index.asc())
        .all()
    )


# 5. Create document
@router.post("/", response_model=DocumentResponse)
def create_document(
    document: DocumentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ensure_patient_access(db, current_user, document.patient_id)

    patient = (
        db.query(User)
        .filter(User.id == document.patient_id)
        .first()
    )

    if patient is None:
        raise HTTPException(
            status_code=404,
            detail="Patient not found",
        )

    new_document = Document(
        title=document.title,
        file_name=document.file_name,
        file_path=document.file_path,
        file_type=document.file_type,
        page_count=document.page_count or 0,
        source_metadata=document.source_metadata,
        patient_id=document.patient_id,
    )

    db.add(new_document)
    db.commit()
    db.refresh(new_document)

    return new_document


# 6. Upload PDF
@router.post(
    "/upload",
    response_model=DocumentUploadResponse,
)
async def upload_pdf_document(
    file: UploadFile = File(...),
    title: Optional[str] = Form(default=None),
    patient_id: Optional[int] = Form(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    filename = file.filename or "medical_report.pdf"

    if (
        not filename.lower().endswith(".pdf")
        and (file.content_type or "") != "application/pdf"
    ):
        raise HTTPException(
            status_code=400,
            detail="Only PDF files are supported.",
        )

    effective_patient_id = (
        patient_id
        if patient_id is not None
        else current_user.id
    )

    ensure_patient_access(
        db,
        current_user,
        effective_patient_id,
    )

    file_bytes = await file.read()

    if not file_bytes:
        raise HTTPException(
            status_code=400,
            detail="Uploaded PDF file is empty.",
        )

    if len(file_bytes) > 20 * 1024 * 1024:
        raise HTTPException(
            status_code=413,
            detail="Uploaded PDF exceeds the 20 MB limit.",
        )

    if not file_bytes.startswith(b"%PDF-"):
        raise HTTPException(
            status_code=400,
            detail="Uploaded file is not a valid PDF document.",
        )

    file_hash = _sha256_bytes(file_bytes)
    duplicate = _find_duplicate_document(
        db,
        effective_patient_id,
        file_hash,
    )
    if duplicate is not None:
        raise HTTPException(
            status_code=409,
            detail=f"Duplicate PDF: this exact file has already been uploaded (Document ID: {duplicate.id}, Title: {duplicate.title}).",
        )

    saved_path = save_uploaded_pdf_bytes(
        filename,
        file_bytes,
    )

    new_document = Document(
        title=(title or filename.rsplit(".", 1)[0]).strip()[:200],
        file_name=filename,
        file_path=saved_path,
        file_type="pdf",
        patient_id=effective_patient_id,
    )

    db.add(new_document)
    db.commit()
    db.refresh(new_document)

    try:
        ingest_stats = ingest_pdf_document(
            db,
            new_document,
            saved_path,
            source_type="pdf",
            file_sha256=file_hash,
        )

    except Exception as exc:
        db.rollback()
        try:
            db.delete(new_document)
            db.commit()
        except Exception:
            db.rollback()
        try:
            Path(saved_path).unlink(missing_ok=True)
        except Exception:
            pass
        raise HTTPException(
            status_code=422,
            detail=f"PDF upload failed during processing: {str(exc)}",
        )

    return DocumentUploadResponse(
        document=DocumentResponse.model_validate(new_document),
        chunks_created=ingest_stats["chunks_created"],
        pages_extracted=ingest_stats["pages_extracted"],
        sections_found=ingest_stats["sections_found"],
        vector_backend=ingest_stats["vector_backend"],
    )


# 7. Update document
@router.put(
    "/{document_id}",
    response_model=DocumentResponse,
)
def update_document(
    document_id: int,
    document_data: DocumentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    document = (
        db.query(Document)
        .filter(Document.id == document_id)
        .first()
    )

    if document is None:
        raise HTTPException(
            status_code=404,
            detail="Document not found",
        )

    ensure_patient_access(db, current_user, document.patient_id)
    ensure_patient_access(db, current_user, document_data.patient_id)

    document.title = document_data.title
    document.file_name = document_data.file_name
    document.file_path = document_data.file_path
    document.file_type = document_data.file_type
    document.patient_id = document_data.patient_id

    if document_data.page_count is not None:
        document.page_count = document_data.page_count

    if document_data.source_metadata is not None:
        document.source_metadata = document_data.source_metadata

    db.commit()
    db.refresh(document)

    return document


# 8. Delete document
@router.delete("/{document_id}")
def delete_document(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    document = (
        db.query(Document)
        .filter(Document.id == document_id)
        .first()
    )

    if document is None:
        raise HTTPException(
            status_code=404,
            detail="Document not found",
        )

    ensure_patient_access(db, current_user, document.patient_id)

    file_path = document.file_path
    db.delete(document)
    db.commit()

    still_referenced = (
        db.query(Document)
        .filter(Document.file_path == file_path)
        .first()
    )
    if not still_referenced and file_path:
        try:
            resolved = Path(file_path).resolve()
            if resolved.is_relative_to(Path(settings.UPLOAD_DIR).resolve()):
                resolved.unlink(missing_ok=True)
        except Exception:
            pass

    return {
        "message": "Document deleted successfully",
    }
