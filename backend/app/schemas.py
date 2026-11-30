from pydantic import BaseModel, Field
from typing import Literal


class InvestigationRequest(BaseModel):
    prompt: str = Field(min_length=3, max_length=20000)
    failed_output: str = Field(default="", max_length=30000)
    expected_result: str = Field(min_length=3, max_length=10000)

    model: Literal[
        "gemini",
        "openai",
        "local"
    ] = "gemini"

    repeats: int = Field(default=3, ge=1, le=5)
