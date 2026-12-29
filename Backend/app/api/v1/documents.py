from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from sqlalchemy.orm import Session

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
from app.services.pdf_service import ingest_pdf_document, save_uploaded_pdf_bytes

router = APIRouter()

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

@router.get("/{document_id}", response_model=DocumentResponse)
def get_document_by_id(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    document = db.query(Document).filter(Document.id == document_id).first()

    if document is None:
        raise HTTPException(
            status_code=404,
            detail="Document not found",
        )

    ensure_patient_access(db, current_user, document.patient_id)
    return document

@router.get("/{document_id}/chunks", response_model=list[DocumentChunkResponse])
def get_document_chunks(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    document = db.query(Document).filter(Document.id == document_id).first()
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found")

    ensure_patient_access(db, current_user, document.patient_id)
    return (
        db.query(DocumentChunk)
        .filter(DocumentChunk.document_id == document_id)
        .order_by(DocumentChunk.chunk_index.asc())
        .all()
    )

@router.post("/", response_model=DocumentResponse)
def create_document(
    document: DocumentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ensure_patient_access(db, current_user, document.patient_id)

    patient = db.query(User).filter(User.id == document.patient_id).first()
    if patient is None:
        raise HTTPException(status_code=404, detail="Patient not found")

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

@router.post("/upload", response_model=DocumentUploadResponse)
async def upload_pdf_document(
    file: UploadFile = File(...),
    title: Optional[str] = Form(default=None),
    patient_id: Optional[int] = Form(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    filename = file.filename or "medical_report.pdf"
    if not filename.lower().endswith(".pdf") and (file.content_type or "") != "application/pdf":
        raise HTTPException(status_code=400, detail="Only PDF files are supported.")

    effective_patient_id = patient_id if patient_id is not None else current_user.id
    ensure_patient_access(db, current_user, effective_patient_id)

    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(status_code=400, detail="Uploaded PDF file is empty.")

    saved_path = save_uploaded_pdf_bytes(filename, file_bytes)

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
        ingest_stats = ingest_pdf_document(db, new_document, saved_path, source_type="pdf")
    except Exception as exc:
        raise HTTPException(
            status_code=422,
            detail=f"PDF uploaded but text extraction failed: {str(exc)}",
        )

    return DocumentUploadResponse(
        document=DocumentResponse.model_validate(new_document),
        chunks_created=ingest_stats["chunks_created"],
        pages_extracted=ingest_stats["pages_extracted"],
        sections_found=ingest_stats["sections_found"],
        vector_backend=ingest_stats["vector_backend"],
    )

@router.put("/{document_id}", response_model=DocumentResponse)
def update_document(
    document_id: int,
    document_data: DocumentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    document = db.query(Document).filter(Document.id == document_id).first()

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

@router.delete("/{document_id}")
def delete_document(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    document = db.query(Document).filter(Document.id == document_id).first()

    if document is None:
        raise HTTPException(
            status_code=404,
            detail="Document not found",
        )

    ensure_patient_access(db, current_user, document.patient_id)

    db.delete(document)
    db.commit()

    return {
        "message": "Document deleted successfully",
    }
