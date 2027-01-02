import os
import sys
import unittest

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

from fastapi import HTTPException

from app.api.v1.documents import _sha256_bytes
from app.services.assistant_service import (
    _build_conversational_response,
    _build_grounded_statements,
    _build_retrieval_query,
    _classify_question_intent,
    _compute_confidence,
    _format_history_context,
    _generate_follow_up_questions,
)
from app.services.auth_service import (
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)
from app.services.pdf_service import (
    _detect_section_heading,
    _tokenize,
    chunk_text_with_overlap,
    cosine_similarity,
)


class TestPdfServiceUnit(unittest.TestCase):
    def test_cosine_similarity_identical_unnormalized(self):
        self.assertAlmostEqual(cosine_similarity([3.0, 4.0], [6.0, 8.0]), 1.0, places=5)

    def test_cosine_similarity_orthogonal(self):
        self.assertAlmostEqual(cosine_similarity([1.0, 0.0], [0.0, 1.0]), 0.0, places=5)

    def test_cosine_similarity_opposite(self):
        self.assertAlmostEqual(cosine_similarity([1.0, 2.0], [-1.0, -2.0]), -1.0, places=5)

    def test_cosine_similarity_edge_cases(self):
        self.assertEqual(cosine_similarity([], []), 0.0)
        self.assertEqual(cosine_similarity([1.0, 0.0], [1.0]), 0.0)
        self.assertEqual(cosine_similarity([0.0, 0.0], [1.0, 2.0]), 0.0)

    def test_tokenize_removes_stopwords_and_punctuation(self):
        tokens = _tokenize("The patient has a FEVER, cough and sore-throat!")
        self.assertIn("fever", tokens)
        self.assertIn("cough", tokens)
        self.assertIn("sore", tokens)
        self.assertIn("throat", tokens)
        self.assertNotIn("the", tokens)
        self.assertNotIn("and", tokens)
        self.assertNotIn("patient", tokens)

    def test_chunk_text_with_overlap_empty_and_short(self):
        self.assertEqual(chunk_text_with_overlap(""), [])
        self.assertEqual(chunk_text_with_overlap("   "), [])
        self.assertEqual(chunk_text_with_overlap("Short note."), ["Short note."])

    def test_chunk_text_with_overlap_long_text(self):
        long_text = " ".join([f"word{i}" for i in range(150)])
        chunks = chunk_text_with_overlap(long_text, chunk_size=200, overlap=40)
        self.assertGreater(len(chunks), 2)
        for ch in chunks:
            self.assertLessEqual(len(ch), 200)
        overlap_words = set(chunks[0].split()) & set(chunks[1].split())
        self.assertTrue(len(overlap_words) > 0)

    def test_detect_section_heading(self):
        self.assertEqual(_detect_section_heading("Diagnosis:", "General"), "Diagnosis")
        self.assertEqual(_detect_section_heading("LAB RESULTS", "General"), "LAB RESULTS")
        self.assertEqual(_detect_section_heading("CUSTOM SECTION", "General"), "Custom Section")
        self.assertEqual(
            _detect_section_heading("1. Clinical Findings", "General"),
            "1. Clinical Findings",
        )
        self.assertEqual(
            _detect_section_heading("Patient reported mild headache for two days.", "Diagnosis"),
            "Diagnosis",
        )

    def test_sha256_bytes_deterministic(self):
        self.assertEqual(_sha256_bytes(b"abc"), _sha256_bytes(b"abc"))
        self.assertNotEqual(_sha256_bytes(b"abc"), _sha256_bytes(b"abd"))


class TestAuthServiceUnit(unittest.TestCase):
    def test_password_hash_and_verify(self):
        hashed = hash_password("SecurePass@2027")
        self.assertTrue(hashed.startswith("$2"))
        self.assertTrue(verify_password("SecurePass@2027", hashed))
        self.assertFalse(verify_password("WrongPass@2027", hashed))
        self.assertFalse(verify_password("SecurePass@2027", "plaintext"))

    def test_jwt_encode_and_decode(self):
        token = create_access_token(42, "user@example.com", "patient")
        payload = decode_access_token(token)
        self.assertEqual(payload["sub"], "42")
        self.assertEqual(payload["email"], "user@example.com")
        self.assertEqual(payload["role"], "patient")

    def test_jwt_invalid_raises_401(self):
        with self.assertRaises(HTTPException) as ctx:
            decode_access_token("not.a.valid.token")
        self.assertEqual(ctx.exception.status_code, 401)


class TestAssistantServiceUnit(unittest.TestCase):
    def test_classify_question_intent(self):
        self.assertEqual(_classify_question_intent("Hi"), "greeting")
        self.assertEqual(_classify_question_intent("hello!"), "greeting")
        self.assertEqual(_classify_question_intent("Thanks a lot"), "thanks")
        self.assertEqual(_classify_question_intent("What can you do?"), "help")
        self.assertEqual(_classify_question_intent("I have fever and cough"), "diagnosis")
        self.assertEqual(_classify_question_intent("Tell me about Paracetamol"), "knowledge")

    def test_build_retrieval_query_enriches_followup(self):
        history = [
            {"role": "user", "content": "Tell me about Metformin"},
            {"role": "assistant", "content": "Metformin controls blood glucose."},
        ]
        enriched = _build_retrieval_query("What are its side effects?", history)
        self.assertIn("Metformin", enriched)
        self.assertIn("side effects", enriched)

    def test_build_retrieval_query_preserves_standalone_long_question(self):
        history = [{"role": "user", "content": "Tell me about Metformin"}]
        standalone = "Explain the common symptoms and treatments associated with Asthma"
        self.assertEqual(_build_retrieval_query(standalone, history), standalone)

    def test_format_history_context_truncates_and_caps(self):
        history = [
            {"role": "user", "content": "First " + ("x" * 350)},
            {"role": "assistant", "content": "Reply 1"},
            {"role": "user", "content": "Second"},
            {"role": "assistant", "content": "Reply 2"},
            {"role": "user", "content": "Third"},
        ]
        formatted = _format_history_context(history)
        self.assertNotIn("First", formatted)
        self.assertIn("Assistant: Reply 1", formatted)
        self.assertIn("User: Third", formatted)

    def test_compute_confidence(self):
        self.assertEqual(_compute_confidence([], {}, "greeting"), (1.0, "conversational"))
        self.assertEqual(_compute_confidence([], {}, "knowledge"), (0.0, "no_evidence"))
        score, label = _compute_confidence([{"score": 0.78}], {}, "knowledge")
        self.assertEqual(label, "high")
        self.assertGreaterEqual(score, 0.75)
        score_g, label_g = _compute_confidence([], {"structured_paths": ["A->B"]}, "diagnosis")
        self.assertEqual(label_g, "high")
        self.assertEqual(score_g, 0.65)
        _, label_low = _compute_confidence([{"score": 0.25}], {}, "knowledge")
        self.assertEqual(label_low, "low")

    def test_generate_follow_up_questions_pdf_mode(self):
        chunks = [{"section_name": "Lab Results", "content": "HbA1c 6.4%"}]
        suggestions = _generate_follow_up_questions("knowledge", chunks, {}, selected_document_id=3)
        self.assertTrue(len(suggestions) >= 2)
        self.assertIn("Lab Results", suggestions[0])

    def test_generate_follow_up_questions_graph_mode(self):
        graph_ctx = {
            "matched_drugs": [{"name": "Amoxicillin"}],
            "matched_diseases": ["Bacterial Pharyngitis"],
            "allergy_alerts": ["Penicillin allergy conflict"],
        }
        suggestions = _generate_follow_up_questions("diagnosis", [], graph_ctx, None)
        self.assertEqual(len(suggestions), 3)
        self.assertTrue(any("Amoxicillin" in s for s in suggestions))

    def test_conversational_response(self):
        text, followups = _build_conversational_response("greeting", "Suraj Mali", None)
        self.assertIn("Suraj", text)
        self.assertTrue(len(followups) > 0)
        pdf_text, _ = _build_conversational_response("greeting", "Suraj Mali", "Blood Report")
        self.assertIn("Blood Report", pdf_text)

    def test_build_grounded_statements_no_evidence(self):
        answer, stmts = _build_grounded_statements([], {}, "knowledge")
        self.assertEqual(stmts, [])
        self.assertIn("No matching information", answer)


if __name__ == "__main__":
    unittest.main()
