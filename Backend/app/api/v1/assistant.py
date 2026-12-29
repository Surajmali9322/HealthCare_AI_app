from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.models.user import User
from app.services.assistant_service import run_assistant_workflow
from app.services.auth_service import get_current_user

router = APIRouter()


class AssistantAskRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=1500)
    patient_id: Optional[int] = None


class CitationStatement(BaseModel):
    statement: str
    source_document: Optional[str] = None
    page_number: Optional[int] = None
    section_name: Optional[str] = None
    supporting_evidence: Optional[str] = None
    graph_path: Optional[str] = None


class EvidenceItem(BaseModel):
    source_document: str
    page_number: int
    section_name: str
    supporting_evidence: str
    score: float
    source_type: str


class AssistantAskResponse(BaseModel):
    answer: str
    output_type: str
    source_document: Optional[str] = None
    page_number: Optional[int] = None
    section_name: Optional[str] = None
    supporting_evidence: Optional[str] = None
    graph_path: Optional[str] = None
    graph_paths: list[str]
    allergy_alerts: list[str]
    statements: list[CitationStatement]
    evidence: list[EvidenceItem]
    llm_model: str
    trace_id: str
    langfuse_enabled: bool


@router.get("/test")
def test_assistant():
    return {"message": "AI Assistant (LangGraph + Graph-RAG) API is Working!"}


@router.post("/ask", response_model=AssistantAskResponse)
def ask_assistant(
    payload: AssistantAskRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not payload.question.strip():
        raise HTTPException(status_code=400, detail="Question cannot be empty.")

    result = run_assistant_workflow(
        db=db,
        current_user=current_user,
        question=payload.question.strip(),
        target_patient_id=payload.patient_id,
    )
    return result
