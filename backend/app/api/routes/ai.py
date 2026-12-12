from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field, StringConstraints
from typing_extensions import Annotated

from app.security.auth import require
from app.services import ai

router = APIRouter(prefix="/ai", tags=["ai"])


class Turn(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(min_length=1, max_length=20000)


class ChatIn(BaseModel):
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000)]
    history: list[Turn] = Field(default=[], max_length=20)


@router.post("/chat")
def chat(body: ChatIn, user=Depends(require("finin-ai"))):
    return ai.answer(user, body.message, body.history)
