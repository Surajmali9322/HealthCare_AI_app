"""
Idempotent seed script for Healthcare AI Mobile Application.
Creates:
  - Demo Patients & Doctors (with real bcrypt password hashes)
  - Authorised Doctor <-> Patient permissions (strict access control demo)
  - Knowledge Graph Entities (Symptom, Disease/Condition, Drug, Allergy)
  - Knowledge Graph Relationships (Symptom -> Disease -> Drug, Patient <-> Allergy, Symptom <-> Allergy)
  - 1,000 Synthetic Healthcare Records with full source metadata
  - 2 Real Multi-page Medical Reference PDFs extracted, chunked, embedded & stored in PostgreSQL
"""
import random
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BASE_DIR))

from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas
from sqlalchemy import text

from app.core.config import settings
from app.database.connection import Base, SessionLocal, engine
from app.models import (
    Allergy,
    Disease,
    DiseaseDrugLink,
    DoctorPatientPermission,
    Document,
    DocumentChunk,
    Drug,
    PatientAllergy,
    PatientSymptom,
    Record,
    Symptom,
    SymptomAllergyLink,
    SymptomDiseaseLink,
    User,
)
from app.services.auth_service import hash_password
from app.services.pdf_service import ingest_pdf_document

def _apply_migrations():
    statements = [
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS mobile VARCHAR(20);",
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

def _get_or_create_user(db, name: str, email: str, mobile: str, password: str, role: str) -> User:
    user = db.query(User).filter(User.email == email).first()
    if user:
        return user
    user = User(
        name=name,
        email=email,
        mobile=mobile,
        password=hash_password(password),
        role=role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user

def _generate_pdf(path: Path, title: str, pages_content: list[list[tuple[str, list[str]]]]):
    path.parent.mkdir(parents=True, exist_ok=True)
    c = canvas.Canvas(str(path), pagesize=letter)
    width, height = letter
    for page_idx, sections in enumerate(pages_content):
        y = height - 60
        c.setFont("Helvetica-Bold", 15)
        c.drawString(50, y, title)
        c.setFont("Helvetica", 9)
        c.drawString(width - 110, y, f"Page {page_idx + 1}")
        y -= 32

        for heading, paragraphs in sections:
            c.setFont("Helvetica-Bold", 12)
            c.drawString(50, y, f"{heading}:")
            y -= 18
            c.setFont("Helvetica", 10)
            for para in paragraphs:
                words = para.split()
                line = ""
                for w in words:
                    if len(line) + len(w) + 1 <= 85:
                        line = (line + " " + w).strip()
                    else:
                        c.drawString(60, y, line)
                        y -= 14
                        line = w
                        if y < 60:
                            c.showPage()
                            y = height - 60
                            c.setFont("Helvetica", 10)
                if line:
                    c.drawString(60, y, line)
                    y -= 18
            y -= 8
        c.showPage()
    c.save()

def seed():
    Base.metadata.create_all(bind=engine)
    _apply_migrations()
    db = SessionLocal()

    try:
        patient_aarav = _get_or_create_user(
            db, "Aarav Patil", "patient1@health.ai", "9876543210", "Patient@123", "patient"
        )
        patient_sneha = _get_or_create_user(
            db, "Sneha Kulkarni", "patient2@health.ai", "9876543211", "Patient@123", "patient"
        )
        patient_rohit = _get_or_create_user(
            db, "Rohit Deshmukh", "patient3@health.ai", "9876543212", "Patient@123", "patient"
        )

        dr_mehta = _get_or_create_user(
            db, "Dr. Priya Mehta", "dr.mehta@health.ai", "9820011223", "Doctor@123", "doctor"
        )
        dr_sharma = _get_or_create_user(
            db, "Dr. Rohan Sharma", "dr.sharma@health.ai", "9820011224", "Doctor@123", "doctor"
        )

        permissions = [
            (dr_mehta.id, patient_aarav.id),
            (dr_mehta.id, patient_rohit.id),
            (dr_sharma.id, patient_sneha.id),
        ]
        for doc_id, pat_id in permissions:
            exists = (
                db.query(DoctorPatientPermission)
                .filter_by(doctor_id=doc_id, patient_id=pat_id)
                .first()
            )
            if not exists:
                db.add(
                    DoctorPatientPermission(
                        doctor_id=doc_id,
                        patient_id=pat_id,
                        is_active=True,
                        granted_by=pat_id,
                    )
                )
        db.commit()

        src_ref = "Open Clinical Knowledge Guideline v1.0 (Synthetic)"

        symptom_defs = [
            ("Fever", "Elevated body temperature above 37.8 C (100 F)."),
            ("Cough", "Persistent dry or productive reflex clearing the airways."),
            ("Headache", "Pain or pressure sensation in the head or upper neck."),
            ("Sore Throat", "Irritation, pain, or scratchiness in the throat."),
            ("Chest Tightness", "Discomfort or pressure feeling across the chest."),
            ("Shortness of Breath", "Difficulty breathing or feeling breathless on exertion."),
            ("Skin Rash", "Red, itchy, or inflamed patches appearing on the skin."),
            ("Sneezing", "Sudden involuntary expulsion of air triggered by nasal irritation."),
            ("Fatigue", "Persistent tiredness or low energy levels."),
            ("Joint Pain", "Aching, stiffness, or swelling around one or more joints."),
            ("High Blood Pressure Reading", "Systolic BP >= 140 mmHg or diastolic >= 90 mmHg."),
            ("High Blood Sugar", "Fasting blood glucose elevated above 126 mg/dL."),
            ("Nausea", "Queasy feeling or urge to vomit."),
            ("Acidity", "Burning sensation in the chest or upper stomach (heartburn)."),
            ("Body Ache", "Generalized muscular soreness commonly linked to infection."),
        ]
        symptom_map = {}
        for name, desc in symptom_defs:
            obj = db.query(Symptom).filter_by(name=name).first()
            if not obj:
                obj = Symptom(name=name, description=desc, source_name=src_ref)
                db.add(obj)
                db.commit()
                db.refresh(obj)
            symptom_map[name] = obj

        disease_defs = [
            ("Viral Fever", "Infectious", "Common self-limiting viral illness causing fever and body ache."),
            ("Common Cold", "Respiratory", "Mild upper respiratory viral infection affecting nose and throat."),
            ("Bacterial Pharyngitis", "Infectious", "Bacterial throat infection causing painful swallowing and fever."),
            ("Asthma", "Respiratory", "Chronic airway inflammation causing wheezing and breathlessness."),
            ("Allergic Rhinitis", "Allergy", "Immune reaction to dust, pollen, or allergens causing sneezing."),
            ("Migraine", "Neurological", "Recurrent moderate-to-severe headache with sensitivity to light."),
            ("Hypertension", "Cardiovascular", "Persistently elevated arterial blood pressure."),
            ("Type 2 Diabetes", "Metabolic", "Chronic condition affecting blood glucose regulation."),
            ("Acid Reflux (GERD)", "Digestive", "Stomach acid flowing back into the esophagus causing heartburn."),
            ("Osteoarthritis", "Musculoskeletal", "Degenerative joint condition causing stiffness and pain."),
            ("Acute Bronchitis", "Respiratory", "Short-term inflammation of bronchial tubes causing cough."),
            ("Dermatitis", "Skin", "Inflammatory skin condition producing itchy rash."),
        ]
        disease_map = {}
        for name, cat, desc in disease_defs:
            obj = db.query(Disease).filter_by(name=name).first()
            if not obj:
                obj = Disease(name=name, category=cat, description=desc, source_name=src_ref)
                db.add(obj)
                db.commit()
                db.refresh(obj)
            disease_map[name] = obj

        drug_defs = [
            ("Paracetamol", "Analgesic / Antipyretic", "Reduces fever and relieves mild-to-moderate pain.", "Rare liver strain if overdosed.", "Avoid exceeding recommended daily limit.", "acetaminophen"),
            ("Ibuprofen", "NSAID", "Relieves inflammation, pain, joint ache, and fever.", "Stomach upset, acidity, kidney strain.", "Avoid with severe acidity or NSAID allergy.", "nsaid"),
            ("Amoxicillin", "Antibiotic (Penicillin)", "Treats bacterial throat and respiratory infections.", "Nausea, rash, loose motions.", "Contraindicated in Penicillin allergy.", "penicillin"),
            ("Azithromycin", "Antibiotic (Macrolide)", "Alternative antibiotic for bacterial respiratory infections.", "Stomach discomfort, mild nausea.", "Use under doctor supervision.", "macrolide"),
            ("Cetirizine", "Antihistamine", "Relieves sneezing, itchy rash, and allergic rhinitis.", "Mild drowsiness.", "Avoid driving if drowsy.", "antihistamine"),
            ("Salbutamol", "Bronchodilator", "Opens airways during asthma flare or chest tightness.", "Tremors, fast heartbeat.", "Rescue inhaler; review frequent use with doctor.", "beta_agonist"),
            ("Amlodipine", "Calcium Channel Blocker", "Lowers high blood pressure in hypertension.", "Mild ankle swelling, dizziness.", "Do not stop abruptly without doctor advice.", "ccb"),
            ("Metformin", "Biguanide", "First-line medication to control blood glucose in Type 2 Diabetes.", "Mild nausea or stomach upset.", "Take with meals; monitor kidney function.", "biguanide"),
            ("Omeprazole", "Proton Pump Inhibitor", "Reduces stomach acid in GERD / acidity.", "Headache, mild stomach pain.", "Best taken before breakfast.", "ppi"),
            ("Sumatriptan", "Triptan", "Relieves acute migraine headaches.", "Tingling, dizziness, fatigue.", "Consult doctor if cardiovascular history.", "triptan"),
            ("Hydrocortisone Cream", "Topical Corticosteroid", "Reduces redness and itching in dermatitis rash.", "Skin thinning with prolonged use.", "Use thin layer short-term only.", "corticosteroid"),
            ("Sulfamethoxazole", "Antibiotic (Sulfonamide)", "Used for certain bacterial infections.", "Skin rash, nausea.", "Contraindicated in Sulfa allergy.", "sulfa"),
        ]
        drug_map = {}
        for name, dclass, usage, side, safety, agroup in drug_defs:
            obj = db.query(Drug).filter_by(name=name).first()
            if not obj:
                obj = Drug(
                    name=name,
                    drug_class=dclass,
                    usage_info=usage,
                    side_effects=side,
                    safety_notes=safety,
                    allergy_group=agroup,
                    source_name=src_ref,
                )
                db.add(obj)
                db.commit()
                db.refresh(obj)
            drug_map[name] = obj

        allergy_defs = [
            ("Penicillin Allergy", "Skin rash, hives, or breathing difficulty after penicillin antibiotics.", "high", "penicillin"),
            ("NSAID Allergy", "Swelling, wheezing, or stomach reaction to NSAIDs like Ibuprofen.", "moderate", "nsaid"),
            ("Sulfa Allergy", "Itchy skin rash or fever after sulfonamide drugs.", "high", "sulfa"),
            ("Dust Mite Allergy", "Sneezing, itchy eyes, nasal congestion, mild asthma flare.", "low", "environmental"),
            ("Pollen Allergy", "Seasonal sneezing, watery eyes, runny nose.", "low", "environmental"),
        ]
        allergy_map = {}
        for name, reaction, severity, agroup in allergy_defs:
            obj = db.query(Allergy).filter_by(name=name).first()
            if not obj:
                obj = Allergy(
                    name=name,
                    reaction=reaction,
                    severity=severity,
                    allergy_group=agroup,
                    source_name=src_ref,
                )
                db.add(obj)
                db.commit()
                db.refresh(obj)
            allergy_map[name] = obj

        sym_dis_links = [
            ("Fever", "Viral Fever"),
            ("Body Ache", "Viral Fever"),
            ("Fatigue", "Viral Fever"),
            ("Fever", "Bacterial Pharyngitis"),
            ("Sore Throat", "Bacterial Pharyngitis"),
            ("Cough", "Common Cold"),
            ("Sneezing", "Common Cold"),
            ("Sore Throat", "Common Cold"),
            ("Cough", "Acute Bronchitis"),
            ("Chest Tightness", "Acute Bronchitis"),
            ("Chest Tightness", "Asthma"),
            ("Shortness of Breath", "Asthma"),
            ("Sneezing", "Allergic Rhinitis"),
            ("Headache", "Migraine"),
            ("Nausea", "Migraine"),
            ("High Blood Pressure Reading", "Hypertension"),
            ("High Blood Sugar", "Type 2 Diabetes"),
            ("Fatigue", "Type 2 Diabetes"),
            ("Acidity", "Acid Reflux (GERD)"),
            ("Joint Pain", "Osteoarthritis"),
            ("Skin Rash", "Dermatitis"),
        ]
        for sname, dname in sym_dis_links:
            s_id = symptom_map[sname].id
            d_id = disease_map[dname].id
            if not db.query(SymptomDiseaseLink).filter_by(symptom_id=s_id, disease_id=d_id).first():
                db.add(SymptomDiseaseLink(symptom_id=s_id, disease_id=d_id, weight="primary", source_name=src_ref))

        dis_drug_links = [
            ("Viral Fever", "Paracetamol"),
            ("Common Cold", "Paracetamol"),
            ("Common Cold", "Cetirizine"),
            ("Bacterial Pharyngitis", "Amoxicillin"),
            ("Bacterial Pharyngitis", "Azithromycin"),
            ("Acute Bronchitis", "Azithromycin"),
            ("Asthma", "Salbutamol"),
            ("Allergic Rhinitis", "Cetirizine"),
            ("Migraine", "Sumatriptan"),
            ("Migraine", "Ibuprofen"),
            ("Hypertension", "Amlodipine"),
            ("Type 2 Diabetes", "Metformin"),
            ("Acid Reflux (GERD)", "Omeprazole"),
            ("Osteoarthritis", "Ibuprofen"),
            ("Osteoarthritis", "Paracetamol"),
            ("Dermatitis", "Hydrocortisone Cream"),
            ("Dermatitis", "Cetirizine"),
        ]
        for dname, drname in dis_drug_links:
            d_id = disease_map[dname].id
            dr_id = drug_map[drname].id
            if not db.query(DiseaseDrugLink).filter_by(disease_id=d_id, drug_id=dr_id).first():
                db.add(DiseaseDrugLink(disease_id=d_id, drug_id=dr_id, recommendation_type="first_line", source_name=src_ref))

        sym_allergy_links = [
            ("Skin Rash", "Penicillin Allergy"),
            ("Shortness of Breath", "Penicillin Allergy"),
            ("Sneezing", "Dust Mite Allergy"),
            ("Sneezing", "Pollen Allergy"),
            ("Skin Rash", "Sulfa Allergy"),
            ("Chest Tightness", "NSAID Allergy"),
        ]
        for sname, aname in sym_allergy_links:
            s_id = symptom_map[sname].id
            a_id = allergy_map[aname].id
            if not db.query(SymptomAllergyLink).filter_by(symptom_id=s_id, allergy_id=a_id).first():
                db.add(SymptomAllergyLink(symptom_id=s_id, allergy_id=a_id, source_name=src_ref))

        patient_allergies = [
            (patient_aarav.id, "Penicillin Allergy", "Developed mild rash in 2024 after amoxicillin."),
            (patient_sneha.id, "NSAID Allergy", "Avoid ibuprofen; prefer paracetamol."),
            (patient_rohit.id, "Dust Mite Allergy", "Triggers morning sneezing."),
        ]
        for pid, aname, notes in patient_allergies:
            aid = allergy_map[aname].id
            if not db.query(PatientAllergy).filter_by(patient_id=pid, allergy_id=aid).first():
                db.add(PatientAllergy(patient_id=pid, allergy_id=aid, notes=notes))

        patient_symptoms = [
            (patient_aarav.id, "Fever"),
            (patient_aarav.id, "Sore Throat"),
            (patient_sneha.id, "Headache"),
            (patient_sneha.id, "Acidity"),
            (patient_rohit.id, "Sneezing"),
        ]
        for pid, sname in patient_symptoms:
            sid = symptom_map[sname].id
            if not db.query(PatientSymptom).filter_by(patient_id=pid, symptom_id=sid).first():
                db.add(PatientSymptom(patient_id=pid, symptom_id=sid))
        db.commit()

        existing_records = db.query(Record).count()
        target_total = 1000
        if existing_records < target_total:
            rng = random.Random(2026)
            to_create = target_total - existing_records
            patients = [
                (patient_aarav.id, dr_mehta.id),
                (patient_sneha.id, dr_sharma.id),
                (patient_rohit.id, dr_mehta.id),
            ]
            sources = [
                "Synthetic_Clinical_Guide_2026.pdf",
                "Open_Pharmacology_Reference.pdf",
                "Synthetic_OPD_Registry_v1",
            ]
            sections = [
                "Symptoms",
                "Diagnosis",
                "Medications",
                "Allergy & Safety",
                "Follow-up Notes",
            ]
            record_types = ["clinical_note", "diagnosis", "prescription", "lab_summary"]
            dis_names = list(disease_map.keys())
            sym_names = list(symptom_map.keys())

            batch = []
            for i in range(to_create):
                pid, did = rng.choice(patients)
                dis_name = rng.choice(dis_names)
                sym_name = rng.choice(sym_names)
                sec = rng.choice(sections)
                src = rng.choice(sources)
                rtype = rng.choice(record_types)
                batch.append(
                    Record(
                        title=f"{dis_name} - {rtype.replace('_', ' ').title()} #{existing_records + i + 1}",
                        description=(
                            f"Synthetic healthcare case presenting with {sym_name}. "
                            f"Evaluated for {dis_name} under section '{sec}'. "
                            f"Verify patient allergies and follow authorised doctor review."
                        ),
                        record_type=rtype,
                        source_name=src,
                        section_name=sec,
                        patient_id=pid,
                        doctor_id=did,
                    )
                )
                if len(batch) >= 250:
                    db.bulk_save_objects(batch)
                    db.commit()
                    batch = []
            if batch:
                db.bulk_save_objects(batch)
                db.commit()

        ref_pdfs = [
            (
                "Clinical_Symptoms_Diagnosis_Guide.pdf",
                "Clinical Symptoms, Diagnosis and Drug Reference Guide",
                patient_aarav.id,
                [
                    [
                        ("Overview", [
                            "This synthetic open medical reference supports traceable Graph-RAG healthcare queries. Every answer must preserve the source document name, page number, and section heading."
                        ]),
                        ("Symptoms", [
                            "Viral Fever commonly presents with elevated body temperature (fever), body ache, and fatigue lasting 3 to 5 days.",
                            "Bacterial Pharyngitis presents with fever, painful sore throat, and difficulty swallowing. Proper differentiation from viral cold avoids unnecessary antibiotics.",
                            "Asthma presents with chest tightness, wheezing, and shortness of breath, often worsening at night or after dust exposure.",
                        ]),
                        ("Diagnosis", [
                            "Assessment of fever and sore throat requires checking throat inflammation and ruling out bacterial pharyngitis before prescribing antibiotics.",
                            "Allergic Rhinitis is characterized by recurrent sneezing, nasal congestion, and triggers such as dust mite or pollen allergy.",
                        ]),
                    ],
                    [
                        ("Medications", [
                            "Paracetamol is first-line antipyretic and analgesic therapy for Viral Fever and Common Cold to reduce fever and mild body pain.",
                            "Amoxicillin is commonly prescribed for Bacterial Pharyngitis; however, Azithromycin is preferred when a patient has a documented Penicillin Allergy.",
                            "Salbutamol acts as a rapid-acting bronchodilator to relieve Asthma chest tightness and shortness of breath.",
                            "Cetirizine is an antihistamine recommended for Allergic Rhinitis sneezing and Dermatitis itching.",
                        ]),
                        ("Allergy & Safety", [
                            "Critical Safety Rule: Never prescribe Amoxicillin (penicillin group) to patients with Penicillin Allergy due to risk of severe skin rash or breathing difficulty.",
                            "Patients with NSAID Allergy or severe acidity should avoid Ibuprofen and consider Paracetamol for pain or fever control under doctor guidance.",
                            "Always verify patient allergies against drug allergy groups before recommending medication.",
                        ]),
                    ],
                ],
            ),
            (
                "Chronic_Care_and_Pharmacology_Guide.pdf",
                "Chronic Care, Allergy and Pharmacology Safety Manual",
                patient_sneha.id,
                [
                    [
                        ("Overview", [
                            "This guide covers common chronic conditions including Hypertension, Type 2 Diabetes, Migraine, Acid Reflux (GERD), and Osteoarthritis with safety precautions."
                        ]),
                        ("Hypertension & Diabetes", [
                            "High Blood Pressure Reading above 140/90 mmHg requires repeat clinical evaluation for Hypertension. Amlodipine is a widely used calcium channel blocker for blood pressure control.",
                            "High Blood Sugar (fasting glucose above 126 mg/dL) with fatigue suggests screening for Type 2 Diabetes. Metformin is first-line therapy taken with meals.",
                        ]),
                        ("Digestive & Neurological Conditions", [
                            "Acidity and heartburn indicate Acid Reflux (GERD), commonly managed with Omeprazole before breakfast and dietary adjustments.",
                            "Migraine causes recurrent unilateral headache and nausea. Sumatriptan or Ibuprofen may be used if no NSAID allergy or cardiovascular contraindication exists.",
                        ]),
                    ],
                    [
                        ("Musculoskeletal & Skin Care", [
                            "Osteoarthritis presents with joint pain and stiffness. Paracetamol or short-course Ibuprofen may help relieve discomfort alongside physiotherapy.",
                            "Dermatitis causes red itchy skin rash. Short-term Hydrocortisone Cream combined with Cetirizine helps reduce inflammation and itching.",
                        ]),
                        ("Follow-up Notes", [
                            "Authorised doctors should review laboratory results, allergy profiles, and active prescriptions before updating care plans. Patients must only share records with authorised physicians.",
                        ]),
                    ],
                ],
            ),
        ]

        upload_dir = Path(settings.UPLOAD_DIR)
        for fname, title, owner_id, pages_content in ref_pdfs:
            existing_doc = db.query(Document).filter(Document.file_name == fname).first()
            if existing_doc and db.query(DocumentChunk).filter_by(document_id=existing_doc.id).count() > 0:
                continue

            pdf_path = upload_dir / fname
            _generate_pdf(pdf_path, title, pages_content)

            if not existing_doc:
                existing_doc = Document(
                    title=title,
                    file_name=fname,
                    file_path=str(pdf_path),
                    file_type="pdf",
                    patient_id=owner_id,
                )
                db.add(existing_doc)
                db.commit()
                db.refresh(existing_doc)

            ingest_pdf_document(db, existing_doc, str(pdf_path), source_type="reference_pdf")

        print("=== SEED COMPLETE ===")
        print("Users:", db.query(User).count())
        print("Doctor-Patient Permissions:", db.query(DoctorPatientPermission).count())
        print("Records:", db.query(Record).count())
        print("Documents:", db.query(Document).count())
        print("Document Chunks:", db.query(DocumentChunk).count())
        print(
            "KG Entities -> Symptoms:", db.query(Symptom).count(),
            "| Diseases:", db.query(Disease).count(),
            "| Drugs:", db.query(Drug).count(),
            "| Allergies:", db.query(Allergy).count(),
        )
        print(
            "KG Links -> Sym->Dis:", db.query(SymptomDiseaseLink).count(),
            "| Dis->Drug:", db.query(DiseaseDrugLink).count(),
            "| Pat<->Allergy:", db.query(PatientAllergy).count(),
            "| Sym<->Allergy:", db.query(SymptomAllergyLink).count(),
        )
    finally:
        db.close()

if __name__ == "__main__":
    seed()
