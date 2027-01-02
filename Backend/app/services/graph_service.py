from typing import Optional
from sqlalchemy.orm import Session

from app.models.knowledge_graph import (
    Allergy,
    Disease,
    DiseaseDrugLink,
    DoctorPatientPermission,
    PatientAllergy,
    PatientSymptom,
    Symptom,
    SymptomAllergyLink,
    SymptomDiseaseLink,
    Drug,
)
from app.models.user import User

def get_graph_summary(db: Session) -> dict:
    return {
        "entities": {
            "patients": db.query(User).filter(User.role == "patient").count(),
            "doctors": db.query(User).filter(User.role == "doctor").count(),
            "symptoms": db.query(Symptom).count(),
            "diseases": db.query(Disease).count(),
            "drugs": db.query(Drug).count(),
            "allergies": db.query(Allergy).count(),
        },
        "relationships": {
            "doctor_patient_authorised": db.query(DoctorPatientPermission)
            .filter(DoctorPatientPermission.is_active.is_(True))
            .count(),
            "symptom_to_disease": db.query(SymptomDiseaseLink).count(),
            "disease_to_drug": db.query(DiseaseDrugLink).count(),
            "patient_allergies": db.query(PatientAllergy).count(),
            "patient_symptoms": db.query(PatientSymptom).count(),
            "symptom_allergies": db.query(SymptomAllergyLink).count(),
        },
    }

def search_graph_entities(
    db: Session,
    query: str = "",
    category: Optional[str] = None,
    limit: int = 25,
) -> dict:
    q = (query or "").strip().lower()
    cat = (category or "").strip().lower()
    results: dict[str, list[dict]] = {
        "drugs": [],
        "diseases": [],
        "symptoms": [],
        "allergies": [],
        "doctors": [],
    }

    if cat in ("", "all", "medicines", "drugs", "drug"):
        items = db.query(Drug).all()
        for d in items:
            hay = f"{d.name} {d.drug_class or ''} {d.usage_info or ''}".lower()
            if not q or q in hay:
                results["drugs"].append(
                    {
                        "id": d.id,
                        "name": d.name,
                        "drug_class": d.drug_class,
                        "usage_info": d.usage_info,
                        "side_effects": d.side_effects,
                        "safety_notes": d.safety_notes,
                        "allergy_group": d.allergy_group,
                        "source_name": d.source_name,
                    }
                )
        results["drugs"] = results["drugs"][:limit]

    if cat in ("", "all", "diseases", "disease", "conditions"):
        items = db.query(Disease).all()
        for d in items:
            hay = f"{d.name} {d.category or ''} {d.description or ''}".lower()
            if not q or q in hay:
                results["diseases"].append(
                    {
                        "id": d.id,
                        "name": d.name,
                        "category": d.category,
                        "description": d.description,
                        "source_name": d.source_name,
                    }
                )
        results["diseases"] = results["diseases"][:limit]

    if cat in ("", "all", "symptoms", "symptom"):
        items = db.query(Symptom).all()
        for s in items:
            hay = f"{s.name} {s.description or ''}".lower()
            if not q or q in hay:
                results["symptoms"].append(
                    {
                        "id": s.id,
                        "name": s.name,
                        "description": s.description,
                        "source_name": s.source_name,
                    }
                )
        results["symptoms"] = results["symptoms"][:limit]

    if cat in ("", "all", "allergies", "allergy"):
        items = db.query(Allergy).all()
        for a in items:
            hay = f"{a.name} {a.reaction or ''} {a.allergy_group or ''}".lower()
            if not q or q in hay:
                results["allergies"].append(
                    {
                        "id": a.id,
                        "name": a.name,
                        "reaction": a.reaction,
                        "severity": a.severity,
                        "allergy_group": a.allergy_group,
                        "source_name": a.source_name,
                    }
                )
        results["allergies"] = results["allergies"][:limit]

    if cat in ("", "all", "doctors", "doctor"):
        docs = db.query(User).filter(User.role == "doctor").all()
        for doc in docs:
            hay = f"{doc.name} {doc.email}".lower()
            if not q or q in hay:
                results["doctors"].append(
                    {
                        "id": doc.id,
                        "name": doc.name,
                        "email": doc.email,
                        "role": doc.role,
                        "qualification": doc.qualification,
                    }
                )
        results["doctors"] = results["doctors"][:limit]

    return results

def query_graph_for_question(
    db: Session,
    question: str,
    target_patient_id: Optional[int] = None,
) -> dict:
    """
    Traverse Knowledge Graph relationships relevant to a user question:
      - Symptom -> Disease/Condition -> Drug
      - Patient <-> Allergy (safety conflict alerts)
      - Symptom <-> Allergy
      - Patient <-> Authorised Doctor
    """
    q = (question or "").lower()

    all_symptoms = db.query(Symptom).all()
    all_diseases = db.query(Disease).all()
    all_drugs = db.query(Drug).all()
    all_allergies = db.query(Allergy).all()

    matched_symptoms = [s for s in all_symptoms if s.name.lower() in q]
    matched_diseases = [d for d in all_diseases if d.name.lower() in q]
    matched_drugs = [dr for dr in all_drugs if dr.name.lower() in q]
    matched_allergies = [a for a in all_allergies if a.name.lower() in q]

    if not matched_symptoms:
        for s in all_symptoms:
            words = [w for w in s.name.lower().split() if len(w) >= 4]
            if any(w in q for w in words):
                matched_symptoms.append(s)

    if not matched_diseases:
        for d in all_diseases:
            words = [w for w in d.name.lower().split() if len(w) >= 5]
            if any(w in q for w in words):
                matched_diseases.append(d)

    patient_allergies: list[Allergy] = []
    authorised_doctors: list[str] = []
    patient_name: Optional[str] = None

    if target_patient_id is not None:
        patient_obj = db.query(User).filter(User.id == target_patient_id).first()
        if patient_obj:
            patient_name = patient_obj.name
        pa_rows = (
            db.query(Allergy)
            .join(PatientAllergy, PatientAllergy.allergy_id == Allergy.id)
            .filter(PatientAllergy.patient_id == target_patient_id)
            .all()
        )
        patient_allergies.extend(pa_rows)

        doc_rows = (
            db.query(User.name)
            .join(DoctorPatientPermission, DoctorPatientPermission.doctor_id == User.id)
            .filter(
                DoctorPatientPermission.patient_id == target_patient_id,
                DoctorPatientPermission.is_active.is_(True),
            )
            .all()
        )
        authorised_doctors = [r[0] for r in doc_rows]

    graph_paths: list[str] = []
    structured_paths: list[dict] = []
    recommended_drugs: list[Drug] = []
    allergy_alerts: list[str] = []

    for sym in matched_symptoms:
        sd_links = (
            db.query(SymptomDiseaseLink)
            .filter(SymptomDiseaseLink.symptom_id == sym.id)
            .all()
        )
        for sd in sd_links:
            dis = db.query(Disease).filter(Disease.id == sd.disease_id).first()
            if not dis:
                continue
            dd_links = (
                db.query(DiseaseDrugLink)
                .filter(DiseaseDrugLink.disease_id == dis.id)
                .all()
            )
            if not dd_links:
                path_str = f"Symptom({sym.name}) -> Disease({dis.name})"
                if path_str not in graph_paths:
                    graph_paths.append(path_str)
                    structured_paths.append(
                        {
                            "symptom": sym.name,
                            "disease": dis.name,
                            "drug": None,
                            "source_name": sd.source_name or dis.source_name,
                            "path": path_str,
                        }
                    )
            for dd in dd_links:
                dr = db.query(Drug).filter(Drug.id == dd.drug_id).first()
                if not dr:
                    continue
                if dr not in recommended_drugs:
                    recommended_drugs.append(dr)
                path_str = f"Symptom({sym.name}) -> Disease({dis.name}) -> Drug({dr.name})"
                if path_str not in graph_paths:
                    graph_paths.append(path_str)
                    structured_paths.append(
                        {
                            "symptom": sym.name,
                            "disease": dis.name,
                            "drug": dr.name,
                            "source_name": dd.source_name or sd.source_name or dr.source_name,
                            "path": path_str,
                        }
                    )

        sa_links = (
            db.query(SymptomAllergyLink)
            .filter(SymptomAllergyLink.symptom_id == sym.id)
            .all()
        )
        for sa in sa_links:
            alg = db.query(Allergy).filter(Allergy.id == sa.allergy_id).first()
            if alg:
                path_str = f"Symptom({sym.name}) <-> Allergy({alg.name})"
                if path_str not in graph_paths:
                    graph_paths.append(path_str)

    for dis in matched_diseases:
        dd_links = (
            db.query(DiseaseDrugLink)
            .filter(DiseaseDrugLink.disease_id == dis.id)
            .all()
        )
        for dd in dd_links:
            dr = db.query(Drug).filter(Drug.id == dd.drug_id).first()
            if not dr:
                continue
            if dr not in recommended_drugs:
                recommended_drugs.append(dr)
            path_str = f"Disease({dis.name}) -> Drug({dr.name})"
            if path_str not in graph_paths:
                graph_paths.append(path_str)
                structured_paths.append(
                    {
                        "symptom": None,
                        "disease": dis.name,
                        "drug": dr.name,
                        "source_name": dd.source_name or dr.source_name,
                        "path": path_str,
                    }
                )

    for dr in matched_drugs:
        if dr not in recommended_drugs:
            recommended_drugs.append(dr)
        dd_links = (
            db.query(DiseaseDrugLink)
            .filter(DiseaseDrugLink.drug_id == dr.id)
            .all()
        )
        for dd in dd_links:
            dis = db.query(Disease).filter(Disease.id == dd.disease_id).first()
            if not dis:
                continue
            path_str = f"Disease({dis.name}) -> Drug({dr.name})"
            if path_str not in graph_paths:
                graph_paths.append(path_str)
                structured_paths.append(
                    {
                        "symptom": None,
                        "disease": dis.name,
                        "drug": dr.name,
                        "source_name": dd.source_name or dr.source_name,
                        "path": path_str,
                    }
                )

    all_relevant_allergies = {a.id: a for a in (patient_allergies + matched_allergies)}.values()
    for alg in all_relevant_allergies:
        if patient_name and alg in patient_allergies:
            path_str = f"Patient({patient_name}) <-> Allergy({alg.name})"
            if path_str not in graph_paths:
                graph_paths.append(path_str)
        for dr in recommended_drugs:
            if (
                alg.allergy_group
                and dr.allergy_group
                and alg.allergy_group.lower() == dr.allergy_group.lower()
            ):
                alert = (
                    f"Allergy Alert: {dr.name} belongs to '{dr.allergy_group}' group, "
                    f"which conflicts with {alg.name} ({alg.severity or 'moderate'} severity)."
                )
                if alert not in allergy_alerts:
                    allergy_alerts.append(alert)

    for doc_name in authorised_doctors:
        if patient_name:
            path_str = f"Patient({patient_name}) <-> AuthorisedDr({doc_name})"
            if path_str not in graph_paths:
                graph_paths.append(path_str)

    return {
        "matched_symptoms": [s.name for s in matched_symptoms],
        "matched_diseases": [d.name for d in matched_diseases],
        "matched_drugs": [
            {
                "name": dr.name,
                "drug_class": dr.drug_class,
                "usage_info": dr.usage_info,
                "side_effects": dr.side_effects,
                "safety_notes": dr.safety_notes,
                "source_name": dr.source_name,
            }
            for dr in recommended_drugs
        ],
        "patient_allergies": [a.name for a in patient_allergies],
        "authorised_doctors": authorised_doctors,
        "graph_paths": graph_paths,
        "structured_paths": structured_paths,
        "allergy_alerts": allergy_alerts,
    }
