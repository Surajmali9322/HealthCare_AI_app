import uuid
from typing import Optional, TypedDict

import httpx
from langgraph.graph import END, START, StateGraph
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.user import User
from app.services.auth_service import ensure_patient_access, get_permitted_patient_ids
from app.services.graph_service import query_graph_for_question
from app.services.pdf_service import retrieve_relevant_chunks

class AssistantState(TypedDict):
    question: str
    user_id: int
    role: str
    target_patient_id: Optional[int]
    permitted_patient_ids: list[int]
    output_type: str
    retrieved_chunks: list[dict]
    graph_context: dict
    answer: str
    statements: list[dict]
    evidence: list[dict]
    graph_paths: list[str]
    allergy_alerts: list[str]
    llm_model: str
    trace_id: str
    langfuse_enabled: bool

def _log_langfuse_trace(state: AssistantState) -> tuple[str, bool]:
    """Send structured trace to Langfuse when keys are configured; otherwise return local trace ID."""
    trace_id = f"trace-{uuid.uuid4().hex[:12]}"
    if not (settings.LANGFUSE_PUBLIC_KEY and settings.LANGFUSE_SECRET_KEY):
        return trace_id, False

    try:
        from langfuse import Langfuse

        lf = Langfuse(
            public_key=settings.LANGFUSE_PUBLIC_KEY,
            secret_key=settings.LANGFUSE_SECRET_KEY,
            host=settings.LANGFUSE_HOST,
        )
        with lf.start_as_current_span(name="healthcare_graph_rag") as span:
            span.update(
                input={
                    "question": state["question"],
                    "role": state["role"],
                    "output_type": state["output_type"],
                },
                output={
                    "answer": state["answer"],
                    "llm_model": state["llm_model"],
                    "evidence_count": len(state["evidence"]),
                    "graph_paths": state["graph_paths"],
                    "allergy_alerts": state["allergy_alerts"],
                },
                metadata={
                    "trace_id": trace_id,
                    "source_documents": list(
                        {ev["source_document"] for ev in state["evidence"]}
                    ),
                },
            )
        lf.flush()
        return trace_id, True
    except Exception:
        return trace_id, False

def _try_open_source_llm(prompt: str) -> tuple[Optional[str], str]:
    """
    Call configured Open-Source LLM:
      1. OpenAI-compatible open-source endpoint (vLLM / HuggingFace / Groq) if configured
      2. Local Ollama open-source model (recommended: qwen2.5:1.5b for 6GB RAM)
      3. Grounded deterministic synthesizer fallback (ensures 100% traceability offline)
    """
    if settings.LLM_API_URL and settings.LLM_MODEL:
        try:
            headers = {"Content-Type": "application/json"}
            if settings.LLM_API_KEY:
                headers["Authorization"] = f"Bearer {settings.LLM_API_KEY}"
            resp = httpx.post(
                settings.LLM_API_URL.rstrip("/") + "/chat/completions",
                headers=headers,
                json={
                    "model": settings.LLM_MODEL,
                    "messages": [
                        {
                            "role": "system",
                            "content": (
                                "You are a careful Healthcare AI assistant. Answer ONLY using the "
                                "provided retrieved document chunks and knowledge graph paths. "
                                "Cite sources as [Document | Page | Section]. Never invent facts."
                            ),
                        },
                        {"role": "user", "content": prompt},
                    ],
                    "temperature": 0.1,
                    "max_tokens": 350,
                },
                timeout=20.0,
            )
            if resp.status_code == 200:
                data = resp.json()
                text = data["choices"][0]["message"]["content"].strip()
                if text:
                    return text, settings.LLM_MODEL
        except Exception:
            pass

    try:
        resp = httpx.post(
            f"{settings.OLLAMA_BASE_URL.rstrip('/')}/api/generate",
            json={
                "model": settings.OLLAMA_MODEL,
                "prompt": (
                    "You are a Healthcare AI assistant. Use ONLY the provided evidence and graph "
                    "paths. Cite [Document | Page | Section]. Keep the answer concise and safe.\n\n"
                    f"{prompt}"
                ),
                "stream": False,
                "options": {"temperature": 0.1},
            },
            timeout=15.0,
        )
        if resp.status_code == 200:
            text = (resp.json().get("response") or "").strip()
            if text:
                return text, f"ollama/{settings.OLLAMA_MODEL}"
    except Exception:
        pass

    return None, "grounded-synthesizer (open-source-llm-ready: ollama/qwen2.5:1.5b)"

def _build_grounded_statements(
    chunks: list[dict],
    graph_ctx: dict,
    output_type: str,
) -> tuple[str, list[dict]]:
    """
    Build statement-level cited output so EVERY statement links back to
    document_name, page_number, section_name, supporting_evidence, and graph_path.
    """
    statements: list[dict] = []
    answer_lines: list[str] = []

    top_paths = graph_ctx.get("graph_paths", [])
    primary_path = top_paths[0] if top_paths else None

    if graph_ctx.get("structured_paths"):
        for sp in graph_ctx["structured_paths"][:3]:
            if sp["symptom"] and sp["disease"] and sp["drug"]:
                text = (
                    f"Based on the Knowledge Graph, symptom '{sp['symptom']}' is linked to "
                    f"'{sp['disease']}', which commonly maps to drug '{sp['drug']}'."
                )
            elif sp["disease"] and sp["drug"]:
                text = (
                    f"Condition '{sp['disease']}' is associated with medication '{sp['drug']}'."
                )
            else:
                text = f"Symptom '{sp['symptom']}' is linked to condition '{sp['disease']}'."

            matching_chunk = chunks[0] if chunks else None
            stmt = {
                "statement": text,
                "source_document": matching_chunk["document_name"]
                if matching_chunk
                else (sp.get("source_name") or "Knowledge Graph"),
                "page_number": matching_chunk["page_number"] if matching_chunk else None,
                "section_name": matching_chunk["section_name"]
                if matching_chunk
                else "Knowledge Graph",
                "supporting_evidence": matching_chunk["content"][:220]
                if matching_chunk
                else sp["path"],
                "graph_path": sp["path"],
            }
            statements.append(stmt)
            answer_lines.append(text)

    if graph_ctx.get("allergy_alerts"):
        for alert in graph_ctx["allergy_alerts"]:
            stmt = {
                "statement": alert,
                "source_document": chunks[0]["document_name"] if chunks else "Patient Allergy Graph",
                "page_number": chunks[0]["page_number"] if chunks else None,
                "section_name": "Allergy & Safety",
                "supporting_evidence": alert,
                "graph_path": "Patient <-> Allergy <-> Drug",
            }
            statements.append(stmt)
            answer_lines.append(alert)

    for ch in chunks[:3]:
        snippet = ch["content"].strip()
        if len(snippet) > 220:
            snippet = snippet[:217].rstrip() + "..."
        text = (
            f"From {ch['document_name']} (Page {ch['page_number']}, Section: {ch['section_name']}): "
            f"{snippet}"
        )
        stmt = {
            "statement": text,
            "source_document": ch["document_name"],
            "page_number": ch["page_number"],
            "section_name": ch["section_name"],
            "supporting_evidence": ch["content"][:260],
            "graph_path": primary_path,
        }
        statements.append(stmt)
        answer_lines.append(text)

    if not statements:
        fallback_msg = (
            "No matching medical document chunks or knowledge graph entries were found for this query. "
            "Please upload a relevant PDF report or ask about a symptom, disease, drug, or allergy."
        )
        return fallback_msg, []

    safety_note = (
        "Note: This information is grounded in stored medical documents and the knowledge graph. "
        "Please consult your authorised doctor before changing treatment."
    )
    if output_type == "diagnosis":
        header = "Diagnosis-Oriented Summary (Evidence-Backed):"
    else:
        header = "Medical Knowledge Summary (Evidence-Backed):"

    full_answer = f"{header}\n" + "\n".join(f"- {ln}" for ln in answer_lines) + f"\n\n{safety_note}"
    return full_answer, statements

def run_assistant_workflow(
    db: Session,
    current_user: User,
    question: str,
    target_patient_id: Optional[int] = None,
) -> dict:
    permitted_ids = get_permitted_patient_ids(db, current_user)

    if target_patient_id is not None:
        ensure_patient_access(db, current_user, target_patient_id)
        effective_patient_id = target_patient_id
    elif current_user.role.lower() == "patient":
        effective_patient_id = current_user.id
    elif permitted_ids:
        effective_patient_id = permitted_ids[0]
    else:
        effective_patient_id = None

    def classify_intent(state: AssistantState) -> dict:
        q = state["question"].lower()
        diagnosis_words = (
            "symptom", "fever", "cough", "pain", "headache", "rash", "cold",
            "diagnosis", "disease", "condition", "feel", "sick", "allergy",
            "breath", "vomiting", "chest", "fatigue", "dizzy", "nausea",
        )
        output_type = "diagnosis" if any(w in q for w in diagnosis_words) else "knowledge"
        return {"output_type": output_type}

    def retrieve_vector_evidence(state: AssistantState) -> dict:
        chunks = retrieve_relevant_chunks(
            db=db,
            query=state["question"],
            permitted_patient_ids=state["permitted_patient_ids"],
            top_k=5,
            include_shared_library=True,
        )
        return {"retrieved_chunks": chunks}

    def query_kg_node(state: AssistantState) -> dict:
        kg_ctx = query_graph_for_question(
            db=db,
            question=state["question"],
            target_patient_id=state["target_patient_id"],
        )
        return {
            "graph_context": kg_ctx,
            "graph_paths": kg_ctx.get("graph_paths", []),
            "allergy_alerts": kg_ctx.get("allergy_alerts", []),
        }

    def generate_answer_node(state: AssistantState) -> dict:
        chunks = state["retrieved_chunks"]
        kg_ctx = state["graph_context"]
        grounded_answer, statements = _build_grounded_statements(
            chunks=chunks,
            graph_ctx=kg_ctx,
            output_type=state["output_type"],
        )

        context_parts = [
            f"[Doc: {c['document_name']} | Page: {c['page_number']} | Section: {c['section_name']}] {c['content']}"
            for c in chunks[:4]
        ]
        graph_part = "\n".join(kg_ctx.get("graph_paths", [])[:6])
        prompt = (
            f"Question: {state['question']}\n\n"
            f"Evidence Chunks:\n" + "\n".join(context_parts) + "\n\n"
            f"Knowledge Graph Paths:\n{graph_part}\n\n"
            f"Allergy Alerts:\n" + "\n".join(kg_ctx.get("allergy_alerts", []))
        )

        llm_text, model_used = _try_open_source_llm(prompt)
        final_answer = llm_text if llm_text else grounded_answer

        evidence_list = [
            {
                "source_document": c["document_name"],
                "page_number": c["page_number"],
                "section_name": c["section_name"],
                "supporting_evidence": c["content"][:280],
                "score": c["score"],
                "source_type": c["source_type"],
            }
            for c in chunks
        ]

        return {
            "answer": final_answer,
            "statements": statements,
            "evidence": evidence_list,
            "llm_model": model_used,
        }

    def trace_node(state: AssistantState) -> dict:
        trace_id, lf_enabled = _log_langfuse_trace(state)
        return {"trace_id": trace_id, "langfuse_enabled": lf_enabled}

    builder = StateGraph(AssistantState)
    builder.add_node("classify_intent", classify_intent)
    builder.add_node("retrieve_vector_evidence", retrieve_vector_evidence)
    builder.add_node("query_knowledge_graph", query_kg_node)
    builder.add_node("generate_answer", generate_answer_node)
    builder.add_node("trace_workflow", trace_node)

    builder.add_edge(START, "classify_intent")
    builder.add_edge("classify_intent", "retrieve_vector_evidence")
    builder.add_edge("retrieve_vector_evidence", "query_knowledge_graph")
    builder.add_edge("query_knowledge_graph", "generate_answer")
    builder.add_edge("generate_answer", "trace_workflow")
    builder.add_edge("trace_workflow", END)

    workflow = builder.compile()
    result = workflow.invoke(
        {
            "question": question,
            "user_id": current_user.id,
            "role": current_user.role,
            "target_patient_id": effective_patient_id,
            "permitted_patient_ids": permitted_ids,
            "output_type": "knowledge",
            "retrieved_chunks": [],
            "graph_context": {},
            "answer": "",
            "statements": [],
            "evidence": [],
            "graph_paths": [],
            "allergy_alerts": [],
            "llm_model": "",
            "trace_id": "",
            "langfuse_enabled": False,
        }
    )

    primary_evidence = result["evidence"][0] if result["evidence"] else None
    return {
        "answer": result["answer"],
        "output_type": result["output_type"],
        "source_document": primary_evidence["source_document"] if primary_evidence else None,
        "page_number": primary_evidence["page_number"] if primary_evidence else None,
        "section_name": primary_evidence["section_name"] if primary_evidence else None,
        "supporting_evidence": primary_evidence["supporting_evidence"] if primary_evidence else None,
        "graph_path": " | ".join(result["graph_paths"][:3]) if result["graph_paths"] else None,
        "graph_paths": result["graph_paths"],
        "allergy_alerts": result["allergy_alerts"],
        "statements": result["statements"],
        "evidence": result["evidence"],
        "llm_model": result["llm_model"],
        "trace_id": result["trace_id"],
        "langfuse_enabled": result["langfuse_enabled"],
    }
