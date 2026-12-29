from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict


class RecordCreate(BaseModel):
    title: str
    description: Optional[str] = None
    record_type: Optional[str] = "clinical_note"
    source_name: Optional[str] = None
    section_name: Optional[str] = None
    patient_id: int
    doctor_id: Optional[int] = None


class RecordUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    record_type: Optional[str] = None
    source_name: Optional[str] = None
    section_name: Optional[str] = None
    doctor_id: Optional[int] = None


class RecordResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    description: Optional[str] = None
    record_type: Optional[str] = None
    source_name: Optional[str] = None
    section_name: Optional[str] = None
    patient_id: int
    doctor_id: Optional[int] = None
    created_at: Optional[datetime] = None
