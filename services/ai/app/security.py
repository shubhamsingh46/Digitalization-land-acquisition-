from __future__ import annotations

import secrets

from fastapi import Header, HTTPException

from app.config import SERVICE_TOKEN


def require_internal_service_token(
    x_internal_service_token: str | None = Header(default=None, alias="X-Internal-Service-Token"),
) -> None:
    if not SERVICE_TOKEN:
        raise HTTPException(status_code=503, detail="Internal service authentication is not configured")
    if not x_internal_service_token:
        raise HTTPException(status_code=401, detail="Service authentication failed")
    if not secrets.compare_digest(SERVICE_TOKEN, x_internal_service_token):
        raise HTTPException(status_code=401, detail="Service authentication failed")
