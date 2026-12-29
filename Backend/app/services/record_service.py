from typing import Optional
from sqlalchemy.orm import Session

from app.models.record import Record
from app.models.user import User
from app.services.auth_service import get_permitted_patient_ids


def list_accessible_records(
    db: Session,
    current_user: User,
    patient_id: Optional[int] = None,
    limit: int = 100,
    offset: int = 0,
) -> list[Record]:
    permitted_ids = get_permitted_patient_ids(db, current_user)
    if not permitted_ids:
        return []

    query = db.query(Record).filter(Record.patient_id.in_(permitted_ids))
    if patient_id is not None:
        if patient_id not in permitted_ids:
            return []
        query = query.filter(Record.patient_id == patient_id)

    return (
        query.order_by(Record.id.desc())
        .offset(offset)
        .limit(min(max(limit, 1), 200))
        .all()
    )
