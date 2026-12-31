import json
import math
import re
from pathlib import Path
from typing import Optional

import httpx
from pypdf import PdfReader
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.document import Document
from app.models.knowledge_graph import DocumentChunk


EMBEDDING_DIM = 768

STOPWORDS = {
    "the", "and", "for", "with", "that", "this", "from", "are", "was",
    "were", "have", "has", "had", "not", "but", "what", "when",
    "where", "which", "who", "how", "why", "can", "could", "should",
    "would", "will", "about", "into", "your", "you", "they", "their",
    "them", "been", "being", "also", "than", "then", "there", "here",
    "such", "may", "might", "must", "use", "used", "using", "give",
    "tell", "show", "please", "doctor", "patient", "health",
    "aahe", "kya", "mala", "kay", "aani", "sathi", "kase",
}


def detect_pgvector(db: Session) -> bool:
    """Check whether pgvector extension is installed."""

    try:
        row = db.execute(
            text("SELECT 1 FROM pg_extension WHERE extname = 'vector'")
        ).first()

        return row is not None

    except Exception:
        return False


def _tokenize(value: str) -> list[str]:
    tokens = re.findall(
        r"[a-zA-Z0-9]{2,}",
        (value or "").lower()
    )

    return [token for token in tokens if token not in STOPWORDS]


def compute_embedding(text_content: str) -> list[float]:
    """Generate multilingual embeddings using Ollama."""

    if not text_content or not text_content.strip():
        raise ValueError("Embedding text cannot be empty.")

    url = (
        f"{settings.OLLAMA_BASE_URL.rstrip('/')}"
        "/api/embeddings"
    )

    payload = {
        "model": settings.OLLAMA_EMBEDDING_MODEL,
        "prompt": text_content,
    }

    try:
        response = httpx.post(
            url,
            json=payload,
            timeout=120.0,
        )

        response.raise_for_status()

        data = response.json()

        embedding = data.get("embedding")

        if not isinstance(embedding, list):
            raise ValueError(
                "Ollama did not return a valid embedding."
            )

        if len(embedding) != EMBEDDING_DIM:
            raise ValueError(
                f"Expected {EMBEDDING_DIM} dimensions, "
                f"but received {len(embedding)}."
            )

        return [float(value) for value in embedding]

    except httpx.HTTPError as exc:
        raise RuntimeError(
            f"Ollama embedding API failed: {exc}"
        ) from exc


def cosine_similarity(
    a: list[float],
    b: list[float]
) -> float:

    if not a or not b or len(a) != len(b):
        return 0.0

    dot = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))

    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0

    return float(dot / (norm_a * norm_b))


def _detect_section_heading(
    line: str,
    current_section: str
) -> str:

    clean = line.strip()

    if not clean or len(clean) > 65:
        return current_section

    lower = clean.lower().rstrip(":")

    known_headings = (
        "summary", "overview", "symptoms",
        "clinical presentation", "diagnosis",
        "assessment", "differential", "treatment",
        "medication", "medications", "drug", "drugs",
        "prescription", "allergy", "allergies",
        "allergy & safety", "safety", "side effects",
        "contraindications", "dosage", "history",
        "medical history", "findings", "lab results",
        "recommendations", "follow-up", "follow up",
        "follow-up notes", "notes", "plan",
        "precautions", "warning",
        "hypertension & diabetes",
        "digestive & neurological conditions",
        "musculoskeletal & skin care",
    )

    if lower in known_headings:
        return clean.rstrip(":").strip()[:150]

    if (
        clean.endswith(":")
        and 3 <= len(clean) <= 50
        and len(clean.split()) <= 6
    ):
        return clean.rstrip(":").strip()[:150]

    if re.match(
        r"^\d+[\.\)]\s+[A-Z][A-Za-z0-9\s\-&/]{2,40}$",
        clean
    ) and not clean.endswith("."):
        return clean[:150]

    if (
        clean.isupper()
        and 3 <= len(clean) <= 45
        and any(c.isalpha() for c in clean)
        and len(clean.split()) <= 5
    ):
        return clean.title()[:150]

    return current_section


def extract_pdf_pages_with_sections(
    pdf_path: str
) -> list[dict]:

    reader = PdfReader(pdf_path)

    pages_output: list[dict] = []
    current_section = "General"

    for page_idx, page in enumerate(reader.pages, start=1):

        raw_text = page.extract_text() or ""

        lines = [
            line.strip()
            for line in raw_text.splitlines()
            if line.strip()
        ]

        section_blocks: list[dict] = []
        buffer: list[str] = []

        for line in lines:

            detected = _detect_section_heading(
                line,
                current_section
            )

            if detected != current_section:

                if buffer:
                    section_blocks.append({
                        "section_name": current_section,
                        "text": " ".join(buffer).strip()
                    })

                    buffer = []

                current_section = detected

                if (
                    ":" in line
                    and len(line.split(":", 1)[1].strip()) > 2
                ):
                    buffer.append(
                        line.split(":", 1)[1].strip()
                    )

            else:
                buffer.append(line)

        if buffer:
            section_blocks.append({
                "section_name": current_section,
                "text": " ".join(buffer).strip()
            })

        if not section_blocks and raw_text.strip():
            section_blocks.append({
                "section_name": current_section,
                "text": raw_text.strip()
            })

        pages_output.append({
            "page_number": page_idx,
            "sections": section_blocks
        })

    return pages_output


def chunk_text_with_overlap(
    text_content: str,
    chunk_size: int = 450,
    overlap: int = 80
) -> list[str]:

    clean = re.sub(
        r"\s+",
        " ",
        (text_content or "")
    ).strip()

    if not clean:
        return []

    if len(clean) <= chunk_size:
        return [clean]

    chunks: list[str] = []
    start = 0

    while start < len(clean):

        end = min(start + chunk_size, len(clean))

        if end < len(clean):

            space_idx = clean.rfind(
                " ",
                start + int(chunk_size * 0.6),
                end
            )

            if space_idx != -1:
                end = space_idx

        piece = clean[start:end].strip()

        if piece:
            chunks.append(piece)

        if end >= len(clean):
            break

        start = max(end - overlap, start + 1)

    return chunks


def ingest_pdf_document(
    db: Session,
    document: Document,
    pdf_path: str,
    source_type: str = "pdf",
    file_sha256: Optional[str] = None,
) -> dict:

    pages = extract_pdf_pages_with_sections(pdf_path)

    db.query(DocumentChunk).filter(
        DocumentChunk.document_id == document.id
    ).delete()

    sections_found: list[str] = []
    chunk_idx = 0

    for page_info in pages:

        page_num = page_info["page_number"]

        for block in page_info["sections"]:

            sec_name = block["section_name"] or "General"

            if sec_name not in sections_found:
                sections_found.append(sec_name)

            for piece in chunk_text_with_overlap(block["text"]):

                embedding = compute_embedding(
                    f"{sec_name}. {piece}"
                )

                chunk = DocumentChunk(
                    document_id=document.id,
                    patient_id=document.patient_id,
                    document_name=document.file_name,
                    page_number=page_num,
                    section_name=sec_name,
                    chunk_index=chunk_idx,
                    content=piece,
                    embedding_json=json.dumps(embedding),
                    source_type=source_type,
                )

                db.add(chunk)
                chunk_idx += 1

    if chunk_idx == 0:
        raise ValueError("No extractable text found in the uploaded PDF.")

    document.page_count = len(pages)

    metadata = {
        "document_name": document.file_name,
        "pages": len(pages),
        "sections": sections_found,
        "chunks": chunk_idx,
        "embedding_model": settings.OLLAMA_EMBEDDING_MODEL,
        "embedding_dim": EMBEDDING_DIM,
        "vector_backend": (
            "pgvector"
            if detect_pgvector(db)
            else "postgres_json_vector"
        ),
    }

    if file_sha256:
        metadata["sha256"] = file_sha256

    document.source_metadata = json.dumps(metadata)

    db.commit()
    db.refresh(document)

    return {
        "pages_extracted": len(pages),
        "chunks_created": chunk_idx,
        "sections_found": sections_found,
        "vector_backend": metadata["vector_backend"],
    }


def save_uploaded_pdf_bytes(
    file_name: str,
    file_bytes: bytes
) -> str:

    upload_dir = Path(settings.UPLOAD_DIR)
    upload_dir.mkdir(parents=True, exist_ok=True)

    safe_name = re.sub(
        r"[^a-zA-Z0-9._-]",
        "_",
        file_name or "document.pdf"
    )

    if not safe_name.lower().endswith(".pdf"):
        safe_name += ".pdf"

    target = upload_dir / safe_name

    counter = 1

    while target.exists():

        stem = safe_name[:-4]

        target = upload_dir / f"{stem}_{counter}.pdf"

        counter += 1

    target.write_bytes(file_bytes)

    return str(target)


def retrieve_relevant_chunks(
    db: Session,
    query: str,
    permitted_patient_ids: list[int],
    top_k: int = 5,
    include_shared_library: bool = True,
    selected_document_id: Optional[int] = None,
) -> list[dict]:

    query_vec = compute_embedding(query)
    query_tokens = set(_tokenize(query))

    candidates_query = db.query(DocumentChunk)

    if selected_document_id is not None:

        if not permitted_patient_ids:
            return []

        candidates_query = candidates_query.filter(
            DocumentChunk.document_id == selected_document_id,
            DocumentChunk.patient_id.in_(permitted_patient_ids),
            DocumentChunk.source_type != "reference_pdf",
        )

    else:

        if include_shared_library and permitted_patient_ids:

            candidates_query = candidates_query.filter(
                (DocumentChunk.patient_id.in_(permitted_patient_ids))
                | (DocumentChunk.source_type == "reference_pdf")
            )

        elif include_shared_library:

            candidates_query = candidates_query.filter(
                DocumentChunk.source_type == "reference_pdf"
            )

        else:

            candidates_query = candidates_query.filter(
                DocumentChunk.patient_id.in_(permitted_patient_ids)
            )

    candidates = candidates_query.all()

    scored: list[tuple[float, DocumentChunk]] = []

    for chunk in candidates:

        try:
            vec = json.loads(chunk.embedding_json)
        except Exception:
            vec = []

        vec_score = cosine_similarity(query_vec, vec)

        chunk_tokens = set(
            _tokenize(
                f"{chunk.section_name} {chunk.content}"
            )
        )

        overlap = (
            len(query_tokens & chunk_tokens)
            / max(len(query_tokens), 1)
            if query_tokens
            else 0.0
        )

        final_score = (
            0.72 * vec_score
            + 0.28 * overlap
        )

        if final_score >= 0.20:
            scored.append((final_score, chunk))

    scored.sort(
        key=lambda item: item[0],
        reverse=True
    )

    results: list[dict] = []

    for score, chunk in scored[:top_k]:

        results.append({
            "chunk_id": chunk.id,
            "document_id": chunk.document_id,
            "document_name": chunk.document_name,
            "page_number": chunk.page_number,
            "section_name": chunk.section_name,
            "chunk_index": chunk.chunk_index,
            "content": chunk.content,
            "score": round(score, 4),
            "source_type": chunk.source_type,
        })

    return results