from fastapi import APIRouter

from app.api.v1 import auth, users, records, documents, assistant, graph

api_router = APIRouter()


api_router.include_router(
    auth.router,
    prefix="/auth",
    tags=["Authentication"],
)

api_router.include_router(
    users.router,
    prefix="/users",
    tags=["Users"],
)

api_router.include_router(
    records.router
)

api_router.include_router(
    documents.router,
    prefix="/documents",
    tags=["Documents"],
)

api_router.include_router(
    assistant.router,
    prefix="/assistant",
    tags=["AI Assistant"],
)

api_router.include_router(
    graph.router,
    prefix="/graph",
    tags=["Knowledge Graph"],
)
