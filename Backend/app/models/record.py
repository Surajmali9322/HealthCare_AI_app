from sqlalchemy import Column, Integer, String, Text, ForeignKey, DateTime
from sqlalchemy.sql import func
from app.database.connection import Base


class Record(Base):

    __tablename__ = "records"

    id = Column(Integer, primary_key=True, index=True)

    title = Column(String(200), nullable=False)

    description = Column(Text, nullable=True)

    record_type = Column(String(50), nullable=True, default="clinical_note")

    source_name = Column(String(255), nullable=True)

    section_name = Column(String(150), nullable=True)

    patient_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)

    doctor_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
