from pydantic import BaseModel, EmailStr, Field
from typing import Optional
from datetime import datetime

# Token Schemas
class Token(BaseModel):
    access_token: str
    token_type: str

class TokenData(BaseModel):
    username: Optional[str] = None

# User Schemas
class UserBase(BaseModel):
    username: str = Field(..., min_length=3, max_length=50)
    email: EmailStr

class UserCreate(UserBase):
    password: str = Field(..., min_length=6)

class UserOut(UserBase):
    id: int
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True

# Service (Microservice) Schemas
class ServiceBase(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    description: Optional[str] = Field(None, max_length=255)
    status: Optional[str] = Field("Healthy", description="Status of the microservice")
    owner: Optional[str] = Field("Platform Engineering", description="Team responsible for the service")
    replica_count: Optional[int] = Field(1, ge=0, le=100)

class ServiceCreate(ServiceBase):
    pass

class ServiceUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=100)
    description: Optional[str] = Field(None, max_length=255)
    status: Optional[str] = None
    owner: Optional[str] = None
    replica_count: Optional[int] = Field(None, ge=0, le=100)

class ServiceOut(ServiceBase):
    id: int
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True
