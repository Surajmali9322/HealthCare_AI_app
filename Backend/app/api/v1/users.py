from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.models.knowledge_graph import DoctorPatientPermission
from app.models.user import User
from app.schemas.user import (
    DoctorPatientPermissionCreate,
    DoctorPatientPermissionResponse,
    UserResponse,
)
from app.services.auth_service import get_current_user, get_permitted_patient_ids

router = APIRouter()

@router.get("/test")
def test_users():
    return {
        "message": "Users API is Working!"
    }

@router.get("/doctors", response_model=list[UserResponse])
def list_doctors(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return db.query(User).filter(User.role == "doctor").order_by(User.id.asc()).all()

@router.get("/my-patients", response_model=list[UserResponse])
def list_my_patients(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role.lower() != "doctor":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only doctors can view authorised patients.",
        )
    permitted_ids = get_permitted_patient_ids(db, current_user)
    if not permitted_ids:
        return []
    return db.query(User).filter(User.id.in_(permitted_ids)).order_by(User.id.asc()).all()

@router.get("/permissions", response_model=list[DoctorPatientPermissionResponse])
def list_permissions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role.lower() == "patient":
        return (
            db.query(DoctorPatientPermission)
            .filter(DoctorPatientPermission.patient_id == current_user.id)
            .all()
        )
    return (
        db.query(DoctorPatientPermission)
        .filter(DoctorPatientPermission.doctor_id == current_user.id)
        .all()
    )

@router.post("/permissions", response_model=DoctorPatientPermissionResponse)
def grant_doctor_permission(
    payload: DoctorPatientPermissionCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role.lower() != "patient" or current_user.id != payload.patient_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the patient can grant a doctor access to their records.",
        )

    doctor = db.query(User).filter(User.id == payload.doctor_id, User.role == "doctor").first()
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found.")

    existing = (
        db.query(DoctorPatientPermission)
        .filter(
            DoctorPatientPermission.doctor_id == payload.doctor_id,
            DoctorPatientPermission.patient_id == payload.patient_id,
        )
        .first()
    )
    if existing:
        existing.is_active = True
        db.commit()
        db.refresh(existing)
        return existing

    perm = DoctorPatientPermission(
        doctor_id=payload.doctor_id,
        patient_id=payload.patient_id,
        is_active=True,
        granted_by=current_user.id,
    )
    db.add(perm)
    db.commit()
    db.refresh(perm)
    return perm
