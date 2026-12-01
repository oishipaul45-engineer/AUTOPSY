from fastapi import APIRouter, Header

from app.access import (
    ACCESS_REQUIRED,
    valid_access_key
)

router = APIRouter(prefix="/api/access")


@router.get("/status")
def access_status(
    x_autopsy_access_key: str = Header(default="")
):

    authorized = (
        not ACCESS_REQUIRED
        or valid_access_key(
            x_autopsy_access_key
        )
    )

    return {
        "access_required": ACCESS_REQUIRED,
        "authorized": authorized,
        "mode": (
            "researcher"
            if authorized
            else "public"
        )
    }
