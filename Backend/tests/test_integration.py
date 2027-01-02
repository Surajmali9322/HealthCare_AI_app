import io
import json
import os
import sys
import unittest
import uuid

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

from fastapi.testclient import TestClient
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas

from app.database.connection import SessionLocal
from app.models import DocumentChunk, User
from app.services.auth_service import create_access_token
from main import app


def _build_pdf_bytes(marker: str) -> bytes:
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=letter)
    c.setFont("Helvetica-Bold", 14)
    c.drawString(50, 740, "Integration Test Medical Report")
    c.setFont("Helvetica-Bold", 12)
    c.drawString(50, 710, "Lab Results:")
    c.setFont("Helvetica", 11)
    c.drawString(60, 690, f"Reference Code: {marker}")
    c.drawString(60, 672, "Patient HbA1c is 6.2 percent.")
    c.drawString(60, 654, "Fasting blood glucose is 112 mg/dL.")
    c.setFont("Helvetica-Bold", 12)
    c.drawString(50, 620, "Recommendations:")
    c.setFont("Helvetica", 11)
    c.drawString(60, 600, "Maintain balanced diet and repeat HbA1c in 3 months.")
    c.showPage()
    c.save()
    return buf.getvalue()


class TestHealthcareIntegration(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)
        cls.db = SessionLocal()
        cls.patient7 = cls.db.query(User).filter(User.id == 7).first()
        cls.patient2 = cls.db.query(User).filter(User.id == 2).first()
        cls.doctor1 = cls.db.query(User).filter(User.id == 1).first()
        cls.h_p7 = {"Authorization": f"Bearer {create_access_token(cls.patient7.id, cls.patient7.email, cls.patient7.role)}"}
        cls.h_p2 = {"Authorization": f"Bearer {create_access_token(cls.patient2.id, cls.patient2.email, cls.patient2.role)}"}
        cls.h_d1 = {"Authorization": f"Bearer {create_access_token(cls.doctor1.id, cls.doctor1.email, cls.doctor1.role)}"}

    @classmethod
    def tearDownClass(cls):
        cls.db.close()

    def test_health_and_database(self):
        r = self.client.get("/")
        self.assertEqual(r.status_code, 200)
        r = self.client.get("/database-test")
        self.assertEqual(r.status_code, 200)
        self.assertIn("Successfully", r.json().get("message", ""))

    def test_auth_register_login_me_and_cleanup(self):
        email = f"int_test_{uuid.uuid4().hex[:8]}@test.local"
        created_id = None
        try:
            r = self.client.post(
                "/auth/register",
                json={
                    "name": "Integration Tester",
                    "email": email,
                    "mobile": "9876543219",
                    "password": "StrongPassword@1",
                    "role": "patient",
                },
            )
            self.assertEqual(r.status_code, 201)
            created_id = r.json()["user"]["id"]
            token = r.json()["access_token"]

            r_me = self.client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
            self.assertEqual(r_me.status_code, 200)
            self.assertEqual(r_me.json()["email"], email)

            r_login = self.client.post(
                "/auth/login",
                json={"email": email, "password": "StrongPassword@1", "role": "patient"},
            )
            self.assertEqual(r_login.status_code, 200)

            r_bad = self.client.post(
                "/auth/login",
                json={"email": email, "password": "WrongPassword@1", "role": "patient"},
            )
            self.assertEqual(r_bad.status_code, 401)
        finally:
            if created_id is not None:
                user = self.db.query(User).filter(User.id == created_id).first()
                if user:
                    self.db.delete(user)
                    self.db.commit()

    def test_doctor_qualification_and_dashboard(self):
        email = f"doc_test_{uuid.uuid4().hex[:8]}@test.local"
        created_id = None
        try:
            r_missing = self.client.post(
                "/auth/register",
                json={
                    "name": "No Qual Doctor",
                    "email": email,
                    "mobile": "9876543218",
                    "password": "StrongPassword@1",
                    "role": "doctor",
                },
            )
            self.assertEqual(r_missing.status_code, 400)

            r_ok = self.client.post(
                "/auth/register",
                json={
                    "name": "Dr. Test Qual",
                    "email": email,
                    "mobile": "9876543218",
                    "password": "StrongPassword@1",
                    "role": "doctor",
                    "qualification": "MBBS, MD (Medicine)",
                },
            )
            self.assertEqual(r_ok.status_code, 201)
            created_id = r_ok.json()["user"]["id"]
            self.assertEqual(r_ok.json()["user"]["qualification"], "MBBS, MD (Medicine)")
            doc_headers = {"Authorization": f"Bearer {r_ok.json()['access_token']}"}

            r_pat_deny = self.client.get("/users/doctor-dashboard", headers=self.h_p7)
            self.assertEqual(r_pat_deny.status_code, 403)

            r_dash = self.client.get("/users/doctor-dashboard", headers=doc_headers)
            self.assertEqual(r_dash.status_code, 200)
            body = r_dash.json()
            self.assertEqual(body["doctor"]["qualification"], "MBBS, MD (Medicine)")
            self.assertIn("authorised_patients", body["stats"])
            self.assertIn("recent_documents", body)
        finally:
            if created_id is not None:
                user = self.db.query(User).filter(User.id == created_id).first()
                if user:
                    self.db.delete(user)
                    self.db.commit()

    def test_rbac_document_isolation(self):
        self.assertEqual(self.client.get("/documents/1", headers=self.h_p2).status_code, 403)
        self.assertEqual(self.client.get("/documents/1/chunks", headers=self.h_p2).status_code, 403)
        self.assertEqual(self.client.get("/documents/1/file", headers=self.h_p2).status_code, 403)
        self.assertEqual(self.client.get("/documents/1", headers=self.h_d1).status_code, 403)
        r_ai = self.client.post(
            "/assistant/ask",
            headers=self.h_d1,
            json={"question": "Summarize", "document_id": 1},
        )
        self.assertIn(r_ai.status_code, (400, 403))

    def test_records_crud_lifecycle(self):
        r = self.client.post(
            "/records/",
            headers=self.h_p7,
            json={"title": "Int Test Record", "description": "Temp check", "patient_id": 7},
        )
        self.assertEqual(r.status_code, 200)
        rec_id = r.json()["id"]
        try:
            self.assertEqual(self.client.get(f"/records/{rec_id}", headers=self.h_p7).status_code, 200)
            r_put = self.client.put(
                f"/records/{rec_id}",
                headers=self.h_p7,
                json={"title": "Int Test Updated"},
            )
            self.assertEqual(r_put.status_code, 200)
            self.assertEqual(r_put.json()["title"], "Int Test Updated")
        finally:
            self.assertEqual(self.client.delete(f"/records/{rec_id}", headers=self.h_p7).status_code, 200)

    def test_knowledge_graph_endpoints(self):
        r_sum = self.client.get("/graph/summary")
        self.assertEqual(r_sum.status_code, 200)
        self.assertGreaterEqual(r_sum.json()["entities"]["drugs"], 12)

        r_search = self.client.get("/graph/search?category=drugs&q=paracetamol")
        self.assertEqual(r_search.status_code, 200)
        self.assertGreaterEqual(len(r_search.json()["drugs"]), 1)

        r_path = self.client.get("/graph/path?query=fever", headers=self.h_p7)
        self.assertEqual(r_path.status_code, 200)
        self.assertGreaterEqual(len(r_path.json()["graph_paths"]), 1)

    def test_upload_validations(self):
        r_txt = self.client.post(
            "/documents/upload",
            headers=self.h_p7,
            files={"file": ("note.txt", io.BytesIO(b"hello"), "text/plain")},
        )
        self.assertEqual(r_txt.status_code, 400)

        r_empty = self.client.post(
            "/documents/upload",
            headers=self.h_p7,
            files={"file": ("empty.pdf", io.BytesIO(b""), "application/pdf")},
        )
        self.assertEqual(r_empty.status_code, 400)

        r_fake = self.client.post(
            "/documents/upload",
            headers=self.h_p7,
            files={"file": ("fake.pdf", io.BytesIO(b"not a pdf"), "application/pdf")},
        )
        self.assertEqual(r_fake.status_code, 400)

    def test_assistant_conversational_and_no_evidence(self):
        r_greet = self.client.post(
            "/assistant/ask",
            headers=self.h_p7,
            json={"question": "Hello!"},
        )
        self.assertEqual(r_greet.status_code, 200)
        g_body = r_greet.json()
        self.assertEqual(g_body["output_type"], "greeting")
        self.assertEqual(g_body["confidence_label"], "conversational")
        self.assertGreaterEqual(len(g_body["follow_up_questions"]), 1)

        r_no_ev = self.client.post(
            "/assistant/ask",
            headers=self.h_p7,
            json={"question": "What is the weather on Mars tomorrow?"},
        )
        self.assertEqual(r_no_ev.status_code, 200)
        ne_body = r_no_ev.json()
        self.assertEqual(ne_body["confidence_label"], "no_evidence")
        self.assertEqual(ne_body["evidence"], [])

    def test_assistant_multiturn_graph_rag(self):
        r = self.client.post(
            "/assistant/ask",
            headers=self.h_p7,
            json={
                "question": "What are its side effects?",
                "history": [
                    {"role": "user", "content": "Tell me about Paracetamol"},
                    {"role": "assistant", "content": "Paracetamol reduces fever and mild pain."},
                ],
            },
        )
        self.assertEqual(r.status_code, 200)
        body = r.json()
        self.assertIn(body["confidence_label"], ("high", "medium", "low"))
        self.assertGreaterEqual(len(body["graph_paths"]), 1)
        self.assertGreaterEqual(len(body["follow_up_questions"]), 1)

    def test_full_pdf_to_rag_pipeline(self):
        marker = f"IT-{uuid.uuid4().hex[:6].upper()}"
        pdf_bytes = _build_pdf_bytes(marker)
        doc_id = None
        try:
            r_up = self.client.post(
                "/documents/upload",
                headers=self.h_p7,
                files={"file": (f"it_{marker}.pdf", io.BytesIO(pdf_bytes), "application/pdf")},
                data={"title": f"IT Report {marker}", "patient_id": "7"},
            )
            self.assertEqual(r_up.status_code, 200)
            doc_id = r_up.json()["document"]["id"]
            self.assertGreaterEqual(r_up.json()["chunks_created"], 1)

            chunks = self.db.query(DocumentChunk).filter(DocumentChunk.document_id == doc_id).all()
            dims = {len(json.loads(c.embedding_json)) for c in chunks}
            self.assertEqual(dims, {768})

            r_dup = self.client.post(
                "/documents/upload",
                headers=self.h_p7,
                files={"file": (f"dup_{marker}.pdf", io.BytesIO(pdf_bytes), "application/pdf")},
                data={"title": "Dup", "patient_id": "7"},
            )
            self.assertEqual(r_dup.status_code, 409)

            r_search = self.client.get(
                f"/documents/search?q=HbA1c%20value%20{marker}&document_id={doc_id}",
                headers=self.h_p7,
            )
            self.assertEqual(r_search.status_code, 200)
            self.assertGreaterEqual(r_search.json()["count"], 1)
            self.assertIn("6.2", r_search.json()["results"][0]["content"])

            r_ask = self.client.post(
                "/assistant/ask",
                headers=self.h_p7,
                json={"question": f"What is the HbA1c value for {marker}?", "document_id": doc_id},
            )
            self.assertEqual(r_ask.status_code, 200)
            body = r_ask.json()
            self.assertGreaterEqual(len(body["evidence"]), 1)
            self.assertIn("6.2", body["answer"])
            self.assertGreaterEqual(len(body["follow_up_questions"]), 1)
        finally:
            if doc_id is not None:
                self.client.delete(f"/documents/{doc_id}", headers=self.h_p7)


if __name__ == "__main__":
    unittest.main()
