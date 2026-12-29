from sqlalchemy import (
    Column,
    Integer,
    String,
    Text,
    ForeignKey,
    DateTime,
    Boolean,
    UniqueConstraint,
)
from sqlalchemy.sql import func

from app.database.connection import Base

class DoctorPatientPermission(Base):
    __tablename__ = "doctor_patient_permissions"

    id = Column(Integer, primary_key=True, index=True)
    doctor_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    patient_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    is_active = Column(Boolean, default=True, nullable=False)
    granted_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    __table_args__ = (
        UniqueConstraint("doctor_id", "patient_id", name="uq_doctor_patient_permission"),
    )

class DocumentChunk(Base):
    __tablename__ = "document_chunks"

    id = Column(Integer, primary_key=True, index=True)
    document_id = Column(Integer, ForeignKey("documents.id", ondelete="CASCADE"), nullable=False, index=True)
    patient_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)

    document_name = Column(String(255), nullable=False, index=True)
    page_number = Column(Integer, nullable=False, index=True)
    section_name = Column(String(200), nullable=False, default="General", index=True)
    chunk_index = Column(Integer, nullable=False)
    content = Column(Text, nullable=False)

    embedding_json = Column(Text, nullable=False)
    source_type = Column(String(50), nullable=False, default="pdf")
    created_at = Column(DateTime(timezone=True), server_default=func.now())

class Symptom(Base):
    __tablename__ = "kg_symptoms"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), unique=True, nullable=False, index=True)
    description = Column(Text, nullable=True)
    source_name = Column(String(255), nullable=True)

class Disease(Base):
    __tablename__ = "kg_diseases"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), unique=True, nullable=False, index=True)
    category = Column(String(100), nullable=True)
    description = Column(Text, nullable=True)
    source_name = Column(String(255), nullable=True)

class Drug(Base):
    __tablename__ = "kg_drugs"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), unique=True, nullable=False, index=True)
    drug_class = Column(String(120), nullable=True)
    usage_info = Column(Text, nullable=True)
    side_effects = Column(Text, nullable=True)
    safety_notes = Column(Text, nullable=True)
    allergy_group = Column(String(120), nullable=True)
    source_name = Column(String(255), nullable=True)

class Allergy(Base):
    __tablename__ = "kg_allergies"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), unique=True, nullable=False, index=True)
    reaction = Column(Text, nullable=True)
    severity = Column(String(50), nullable=True, default="moderate")
    allergy_group = Column(String(120), nullable=True)
    source_name = Column(String(255), nullable=True)

class SymptomDiseaseLink(Base):
    __tablename__ = "kg_symptom_disease"

    id = Column(Integer, primary_key=True, index=True)
    symptom_id = Column(Integer, ForeignKey("kg_symptoms.id", ondelete="CASCADE"), nullable=False, index=True)
    disease_id = Column(Integer, ForeignKey("kg_diseases.id", ondelete="CASCADE"), nullable=False, index=True)
    weight = Column(String(30), nullable=True, default="primary")
    source_name = Column(String(255), nullable=True)

    __table_args__ = (
        UniqueConstraint("symptom_id", "disease_id", name="uq_symptom_disease"),
    )

class DiseaseDrugLink(Base):
    __tablename__ = "kg_disease_drug"

    id = Column(Integer, primary_key=True, index=True)
    disease_id = Column(Integer, ForeignKey("kg_diseases.id", ondelete="CASCADE"), nullable=False, index=True)
    drug_id = Column(Integer, ForeignKey("kg_drugs.id", ondelete="CASCADE"), nullable=False, index=True)
    recommendation_type = Column(String(50), nullable=True, default="first_line")
    source_name = Column(String(255), nullable=True)

    __table_args__ = (
        UniqueConstraint("disease_id", "drug_id", name="uq_disease_drug"),
    )

class PatientAllergy(Base):
    __tablename__ = "kg_patient_allergy"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    allergy_id = Column(Integer, ForeignKey("kg_allergies.id", ondelete="CASCADE"), nullable=False, index=True)
    notes = Column(Text, nullable=True)

    __table_args__ = (
        UniqueConstraint("patient_id", "allergy_id", name="uq_patient_allergy"),
    )

class PatientSymptom(Base):
    __tablename__ = "kg_patient_symptom"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    symptom_id = Column(Integer, ForeignKey("kg_symptoms.id", ondelete="CASCADE"), nullable=False, index=True)
    recorded_at = Column(DateTime(timezone=True), server_default=func.now())

    __table_args__ = (
        UniqueConstraint("patient_id", "symptom_id", name="uq_patient_symptom"),
    )

class SymptomAllergyLink(Base):
    __tablename__ = "kg_symptom_allergy"

    id = Column(Integer, primary_key=True, index=True)
    symptom_id = Column(Integer, ForeignKey("kg_symptoms.id", ondelete="CASCADE"), nullable=False, index=True)
    allergy_id = Column(Integer, ForeignKey("kg_allergies.id", ondelete="CASCADE"), nullable=False, index=True)
    source_name = Column(String(255), nullable=True)

    __table_args__ = (
        UniqueConstraint("symptom_id", "allergy_id", name="uq_symptom_allergy"),
    )
