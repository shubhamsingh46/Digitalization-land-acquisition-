from __future__ import annotations

import asyncio
import logging
import re
import uuid
from pathlib import Path

from fastapi import Depends, FastAPI, File, HTTPException, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.config import MODEL_PATH, validate_configuration
from app.decision_support import build_decision_support
from app.documents.analyzer import ALLOWED_MIME_TYPES, analyze_document
from app.ml.predictor import load_model, predict_delay
from app.schemas import DelayPredictionRequest, DocumentAnalysisResponse, ProjectDecisionContext
from app.security import require_internal_service_token

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger("land_ai.api")

app = FastAPI(
    title="Land Acquisition AI Service",
    version="0.2.0",
    description=(
        "Private advisory service for synthetic delay-risk demonstrations and human-reviewed document extraction. "
        "It does not make legal decisions or approve documents."
    ),
    docs_url="/docs",
    redoc_url=None,
)
_model_bundle: dict | None = None


def get_model_bundle() -> dict:
    global _model_bundle
    if _model_bundle is None:
        _model_bundle = load_model(MODEL_PATH)
    return _model_bundle


@app.middleware("http")
async def request_logging(request: Request, call_next):
    candidate = request.headers.get("x-request-id", "")
    request_id = candidate if re.fullmatch(r"[A-Za-z0-9._:-]{1,80}", candidate) else str(uuid.uuid4())
    request.state.request_id = request_id
    try:
        response = await call_next(request)
    except Exception as error:
        logger.error("request_failed request_id=%s method=%s path=%s error_type=%s", request_id, request.method, request.url.path, type(error).__name__)
        raise
    response.headers["X-Request-ID"] = request_id
    logger.info("request_complete request_id=%s method=%s path=%s status=%d", request_id, request.method, request.url.path, response.status_code)
    return response


@app.exception_handler(RequestValidationError)
async def validation_error_handler(request: Request, error: RequestValidationError):
    return JSONResponse(
        status_code=422,
        content={
            "error": {
                "code": "VALIDATION_ERROR",
                "message": "Check the submitted values and try again.",
                "request_id": getattr(request.state, "request_id", None),
                "details": [
                    {"field": ".".join(str(part) for part in issue["loc"]), "message": issue["msg"]}
                    for issue in error.errors()
                ],
            }
        },
    )


@app.exception_handler(HTTPException)
async def http_error_handler(request: Request, error: HTTPException):
    code_by_status = {401: "UNAUTHENTICATED", 403: "FORBIDDEN", 404: "NOT_FOUND", 413: "PAYLOAD_TOO_LARGE", 422: "INVALID_DOCUMENT", 503: "SERVICE_UNAVAILABLE"}
    safe_detail = str(error.detail)[:240]
    return JSONResponse(
        status_code=error.status_code,
        content={
            "error": {
                "code": code_by_status.get(error.status_code, "REQUEST_FAILED"),
                "message": safe_detail,
                "request_id": getattr(request.state, "request_id", None),
            }
        },
    )


@app.get("/health/live", tags=["health"])
def live() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/health/ready", tags=["health"])
def ready() -> JSONResponse:
    issues = validate_configuration()
    model_ready = Path(MODEL_PATH).is_file()
    ready_state = not issues and model_ready
    return JSONResponse(
        status_code=200 if ready_state else 503,
        content={"status": "ready" if ready_state else "not_ready", "model_ready": model_ready, "service_auth_configured": not any("AI_INTERNAL_SERVICE_TOKEN" in issue for issue in issues)},
    )


@app.post(
    "/v1/delay/predict",
    tags=["delay-prediction"],
    dependencies=[Depends(require_internal_service_token)],
)
def predict(request: DelayPredictionRequest) -> dict:
    try:
        return predict_delay(get_model_bundle(), request.model_dump())
    except FileNotFoundError as error:
        raise HTTPException(status_code=503, detail="Delay model is not trained yet.") from error
    except (ValueError, OSError) as error:
        logger.error("delay_model_unavailable error_type=%s", type(error).__name__)
        raise HTTPException(status_code=503, detail="Delay prediction is temporarily unavailable.") from error


@app.post(
    "/v1/decision-support",
    tags=["decision-support"],
    dependencies=[Depends(require_internal_service_token)],
)
def decision_support(context: ProjectDecisionContext) -> dict:
    try:
        return build_decision_support(context, get_model_bundle())
    except FileNotFoundError as error:
        raise HTTPException(status_code=503, detail="Delay model is not trained yet.") from error
    except (ValueError, OSError) as error:
        logger.error("decision_support_unavailable error_type=%s", type(error).__name__)
        raise HTTPException(status_code=503, detail="Decision support is temporarily unavailable.") from error


@app.post(
    "/v1/documents/analyze",
    response_model=DocumentAnalysisResponse,
    tags=["document-analysis"],
    dependencies=[Depends(require_internal_service_token)],
)
async def analyze_uploaded_document(file: UploadFile = File(...)) -> DocumentAnalysisResponse:
    mime_type = file.content_type or ""
    if mime_type not in ALLOWED_MIME_TYPES:
        raise HTTPException(status_code=415, detail="Only PDF, PNG, and JPEG documents are supported.")
    payload = await file.read(10 * 1024 * 1024 + 1)
    try:
        return await analyze_document(payload, mime_type)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    except RuntimeError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    except asyncio.TimeoutError as error:
        raise HTTPException(status_code=504, detail="Document extraction timed out.") from error
