from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict


class DocumentCreate(BaseModel):
    title: str
    file_name: str
    file_path: str
    file_type: str
    patient_id: int
    page_count: Optional[int] = 0
    source_metadata: Optional[str] = None


class DocumentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    file_name: str
    file_path: str
    file_type: str
    page_count: Optional[int] = 0
    source_metadata: Optional[str] = None
    patient_id: int
    created_at: Optional[datetime] = None


class DocumentChunkResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    document_id: int
    patient_id: int
    document_name: str
    page_number: int
    section_name: str
    chunk_index: int
    content: str
    source_type: str


class DocumentUploadResponse(BaseModel):
    document: DocumentResponse
    chunks_created: int
    pages_extracted: int
    sections_found: list[str]
    vector_backend: str
