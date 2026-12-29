from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.models.user import User
from app.services.auth_service import ensure_patient_access, get_current_user
from app.services.graph_service import (
    get_graph_summary,
    query_graph_for_question,
    search_graph_entities,
)

router = APIRouter()


@router.get("/summary")
def graph_summary(db: Session = Depends(get_db)):
    return get_graph_summary(db)


@router.get("/search")
def graph_search(
    q: str = Query(default=""),
    category: Optional[str] = Query(default=None),
    limit: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db),
):
    return search_graph_entities(db, query=q, category=category, limit=limit)


@router.get("/path")
def graph_path(
    query: str = Query(..., min_length=2),
    patient_id: Optional[int] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if patient_id is not None:
        ensure_patient_access(db, current_user, patient_id)
    effective_patient = patient_id if patient_id is not None else (
        current_user.id if current_user.role.lower() == "patient" else None
    )
    return query_graph_for_question(db, question=query, target_patient_id=effective_patient)
