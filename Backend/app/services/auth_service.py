from datetime import datetime, timedelta, timezone
from typing import Optional

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import settings
from app.database.connection import get_db
from app.models.knowledge_graph import DoctorPatientPermission
from app.models.user import User

bearer_scheme = HTTPBearer(auto_error=False)

def hash_password(plain_password: str) -> str:
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(plain_password.encode("utf-8"), salt).decode("utf-8")

def verify_password(plain_password: str, stored_password: str) -> bool:
    if not stored_password:
        return False
    if stored_password.startswith("$2"):
        try:
            return bcrypt.checkpw(
                plain_password.encode("utf-8"),
                stored_password.encode("utf-8"),
            )
        except Exception:
            return False
    return False

def create_access_token(user_id: int, email: str, role: str) -> str:
    expire = datetime.now(timezone.utc) + timedelta(
        minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES
    )
    payload = {
        "sub": str(user_id),
        "email": email,
        "role": role,
        "exp": expire,
    }
    return jwt.encode(
        payload,
        settings.SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM,
    )

def decode_access_token(token: str) -> dict:
    try:
        return jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has expired. Please login again.",
        )
    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
        )

def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please provide a Bearer JWT token.",
        )

    payload = decode_access_token(credentials.credentials)
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token payload.",
        )

    user = db.query(User).filter(User.id == int(user_id)).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found.",
        )
    return user

def get_permitted_patient_ids(db: Session, current_user: User) -> list[int]:
    """Return patient IDs this user is explicitly authorised to access."""
    role = (current_user.role or "").lower()
    if role == "patient":
        return [current_user.id]

    if role == "doctor":
        rows = (
            db.query(DoctorPatientPermission.patient_id)
            .filter(
                DoctorPatientPermission.doctor_id == current_user.id,
                DoctorPatientPermission.is_active.is_(True),
            )
            .all()
        )
        return [row[0] for row in rows]

    return []

def can_access_patient(db: Session, current_user: User, patient_id: int) -> bool:
    role = (current_user.role or "").lower()
    if role == "patient":
        return current_user.id == patient_id
    if role == "doctor":
        permission = (
            db.query(DoctorPatientPermission)
            .filter(
                DoctorPatientPermission.doctor_id == current_user.id,
                DoctorPatientPermission.patient_id == patient_id,
                DoctorPatientPermission.is_active.is_(True),
            )
            .first()
        )
        return permission is not None
    return False

def ensure_patient_access(db: Session, current_user: User, patient_id: int) -> None:
    if not can_access_patient(db, current_user, patient_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied. You are not authorised to view or modify this patient's data.",
        )
