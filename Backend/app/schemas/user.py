from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    mobile: Optional[str] = None
    qualification: Optional[str] = None
    role: str
    created_at: Optional[datetime] = None


class DoctorPatientPermissionCreate(BaseModel):
    doctor_id: int
    patient_id: int


class DoctorPatientPermissionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    doctor_id: int
    patient_id: int
    is_active: bool
    created_at: Optional[datetime] = None
