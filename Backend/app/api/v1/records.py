from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.models.record import Record
from app.models.user import User
from app.schemas.record import RecordCreate, RecordResponse, RecordUpdate
from app.services.auth_service import ensure_patient_access, get_current_user
from app.services.record_service import list_accessible_records


router = APIRouter(
    prefix="/records",
    tags=["Records"]
)


@router.post("/", response_model=RecordResponse)
def create_record(
    record: RecordCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ensure_patient_access(db, current_user, record.patient_id)

    new_record = Record(
        title=record.title,
        description=record.description,
        record_type=record.record_type or "clinical_note",
        source_name=record.source_name,
        section_name=record.section_name,
        patient_id=record.patient_id,
        doctor_id=record.doctor_id or (current_user.id if current_user.role.lower() == "doctor" else None),
    )

    db.add(new_record)
    db.commit()
    db.refresh(new_record)

    return new_record


@router.get("/", response_model=list[RecordResponse])
def get_records(
    patient_id: Optional[int] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if patient_id is not None:
        ensure_patient_access(db, current_user, patient_id)

    return list_accessible_records(
        db=db,
        current_user=current_user,
        patient_id=patient_id,
        limit=limit,
        offset=offset,
    )


@router.get("/{record_id}", response_model=RecordResponse)
def get_record_by_id(
    record_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = db.query(Record).filter(Record.id == record_id).first()
    if record is None:
        raise HTTPException(status_code=404, detail="Record not found")

    ensure_patient_access(db, current_user, record.patient_id)
    return record


@router.put("/{record_id}", response_model=RecordResponse)
def update_record(
    record_id: int,
    record_data: RecordUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = db.query(Record).filter(Record.id == record_id).first()
    if record is None:
        raise HTTPException(status_code=404, detail="Record not found")

    ensure_patient_access(db, current_user, record.patient_id)

    for field in ("title", "description", "record_type", "source_name", "section_name", "doctor_id"):
        val = getattr(record_data, field)
        if val is not None:
            setattr(record, field, val)

    db.commit()
    db.refresh(record)
    return record


@router.delete("/{record_id}")
def delete_record(
    record_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = db.query(Record).filter(Record.id == record_id).first()
    if record is None:
        raise HTTPException(status_code=404, detail="Record not found")

    ensure_patient_access(db, current_user, record.patient_id)

    db.delete(record)
    db.commit()
    return {"message": "Record deleted successfully"}
