import json
import sys

from app.database.connection import SessionLocal
from app.models.knowledge_graph import DocumentChunk
from app.services.pdf_service import compute_embedding, EMBEDDING_DIM


def main():
    db = SessionLocal()

    try:
        chunks = (
            db.query(DocumentChunk)
            .order_by(DocumentChunk.id)
            .all()
        )

        print("Total chunks found:", len(chunks))

        if not chunks:
            print("No chunks found.")
            return

        # Step 1: Generate all new embeddings first.
        # Database is NOT modified in this step.
        new_embeddings = []

        for index, chunk in enumerate(chunks, start=1):

            text_content = (
                f"{chunk.section_name}. {chunk.content}"
            )

            embedding = compute_embedding(text_content)

            if len(embedding) != EMBEDDING_DIM:
                raise ValueError(
                    f"Invalid embedding for chunk {chunk.id}"
                )

            new_embeddings.append((chunk, embedding))

            print(
                f"Prepared {index}/{len(chunks)} "
                f"| Chunk ID: {chunk.id}"
            )

        # Step 2: Validate all embeddings before database update.
        if len(new_embeddings) != len(chunks):
            raise RuntimeError(
                "Embedding count validation failed."
            )

        if any(
            len(embedding) != EMBEDDING_DIM
            for _, embedding in new_embeddings
        ):
            raise RuntimeError(
                "Embedding dimension validation failed."
            )

        print("\nAll embeddings prepared successfully.")
        print("Updating database now...")

        # Step 3: Update existing rows without deleting them.
        for chunk, embedding in new_embeddings:
            chunk.embedding_json = json.dumps(embedding)

        # Step 4: Save everything in one transaction.
        db.commit()

        print("\nSUCCESS!")
        print("Updated chunks:", len(new_embeddings))
        print("Embedding dimensions:", EMBEDDING_DIM)

    except Exception as exc:
        db.rollback()
        print("\nFAILED. Database transaction rolled back.")
        print("Error:", str(exc))
        sys.exit(1)

    finally:
        db.close()


if __name__ == "__main__":
    main()