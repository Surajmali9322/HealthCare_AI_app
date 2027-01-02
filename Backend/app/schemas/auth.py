from typing import Literal, Optional
from pydantic import BaseModel, Field

from app.schemas.user import UserResponse


class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    email: str = Field(..., min_length=5, max_length=150)
    mobile: Optional[str] = Field(default=None, max_length=20)
    password: str = Field(..., min_length=8, max_length=128)
    role: Literal["patient", "doctor"] = "patient"
    qualification: Optional[str] = Field(default=None, max_length=150)


class LoginRequest(BaseModel):
    email: str
    password: str
    role: Optional[Literal["patient", "doctor"]] = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse
