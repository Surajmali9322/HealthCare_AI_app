from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api.router import api_router
from app.database.connection import engine, Base
from app.models import (
    User,
    Record,
    Document,
    DoctorPatientPermission,
    DocumentChunk,
    Symptom,
    Disease,
    Drug,
    Allergy,
    SymptomDiseaseLink,
    DiseaseDrugLink,
    PatientAllergy,
    PatientSymptom,
    SymptomAllergyLink,
)

app = FastAPI(title="Healthcare AI Mobile Backend (Graph-RAG)")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)


def apply_safe_column_migrations():
    """Add new nullable columns to pre-existing tables without losing existing data."""
    statements = [
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS mobile VARCHAR(20);",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS qualification VARCHAR(150);",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();",
        "ALTER TABLE records ADD COLUMN IF NOT EXISTS record_type VARCHAR(50) DEFAULT 'clinical_note';",
        "ALTER TABLE records ADD COLUMN IF NOT EXISTS source_name VARCHAR(255);",
        "ALTER TABLE records ADD COLUMN IF NOT EXISTS section_name VARCHAR(150);",
        "ALTER TABLE records ADD COLUMN IF NOT EXISTS doctor_id INTEGER REFERENCES users(id);",
        "ALTER TABLE records ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();",
        "ALTER TABLE documents ADD COLUMN IF NOT EXISTS page_count INTEGER DEFAULT 0;",
        "ALTER TABLE documents ADD COLUMN IF NOT EXISTS source_metadata TEXT;",
    ]
    with engine.begin() as conn:
        for stmt in statements:
            conn.execute(text(stmt))


@app.on_event("startup")
def create_database_tables():
    Base.metadata.create_all(bind=engine)
    apply_safe_column_migrations()


@app.get("/")
def home():
    return {"message": "Healthcare AI Backend is Running!"}


@app.get("/database-test")
def database_test():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))

        return {
            "message": "PostgreSQL Database Connected Successfully!"
        }

    except Exception as e:
        return {
            "message": "Database Connection Failed!",
            "error": str(e)
        }
