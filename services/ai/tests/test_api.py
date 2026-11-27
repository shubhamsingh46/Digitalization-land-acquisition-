from __future__ import annotations

import pytest
from fastapi import HTTPException

from app import main, security
from app import config
from app.documents import analyzer
from app.schemas import DelayPredictionRequest, DocumentAnalysisResponse, ProjectDecisionContext

TOKEN = "test-internal-service-token-32-bytes-minimum"


def features() -> dict:
    return {
        "project_type": "irrigation",
        "required_land_area_acres": 100,
        "affected_parcels": 55,
        "pending_approvals": 2,
        "compensation_completion_percent": 72,
        "documentation_completion_percent": 80,
        "workflow_stages_pending": 3,
        "historical_processing_duration_days": 90,
    }


def test_internal_service_authentication_fails_closed(monkeypatch):
    monkeypatch.setattr(security, "SERVICE_TOKEN", "")
    with pytest.raises(HTTPException) as not_configured:
        security.require_internal_service_token(TOKEN)
    assert not_configured.value.status_code == 503

    monkeypatch.setattr(security, "SERVICE_TOKEN", TOKEN)
    with pytest.raises(HTTPException) as missing:
        security.require_internal_service_token(None)
    assert missing.value.status_code == 401
    with pytest.raises(HTTPException) as invalid:
        security.require_internal_service_token("wrong-token")
    assert invalid.value.status_code == 401
    assert security.require_internal_service_token(TOKEN) is None


def test_readiness_rejects_placeholder_internal_token(monkeypatch):
    monkeypatch.setattr(config, "SERVICE_TOKEN", "replace-with-a-random-internal-token-value")
    assert any("placeholder" in issue for issue in config.validate_configuration())


def test_delay_request_validation_and_prediction(trained_bundle, monkeypatch):
    monkeypatch.setattr(main, "_model_bundle", trained_bundle)
    with pytest.raises(Exception):
        DelayPredictionRequest.model_validate({**features(), "workflow_stages_pending": 14})

    result = main.predict(DelayPredictionRequest.model_validate(features()))
    assert result["synthetic_demo"] is True
    assert result["delay_risk_category"] in {"low", "moderate", "high"}
    assert "advisory_notice" in result


def test_decision_support_is_explanatory_and_requires_human_review(trained_bundle, monkeypatch):
    monkeypatch.setattr(main, "_model_bundle", trained_bundle)
    context = ProjectDecisionContext.model_validate(
        {
            "project_identifier": "DEMO-OD-001",
            "project_name": "DEMO River Irrigation Corridor",
            "state": "Odisha",
            "district": "DEMO District",
            "current_stage": "Land survey",
            "project_status": "in_progress",
            "delay_features": features(),
        }
    )
    result = main.decision_support(context)
    assert "DEMO-OD-001" in result["project_summary"]
    assert result["bottlenecks"]
    assert result["suggested_actions"]
    assert "human" in result["review_notice"].lower()


def test_document_analysis_rejects_invalid_signature_and_requires_review(monkeypatch):
    with pytest.raises(ValueError, match="content does not match"):
        analyzer.validate_document_bytes(b"not a pdf", "application/pdf")

    text = "Title deed\nOwner: Demo Person\nSurvey number: 12/4\nVillage: Demo Village"
    fields = analyzer.extract_structured_fields(text)
    result = DocumentAnalysisResponse(
        document_type=fields.document_type,
        summary=analyzer.make_rule_summary(text),
        extracted_fields=fields,
        missing_information=[
            field for field in analyzer.required_fields(fields.document_type) if getattr(fields, field) is None
        ],
        extraction_method="test_stub",
        analysis_mode="rules_only",
        text_character_count=len(text),
    )
    assert result.document_type == "title_deed"
    assert result.extracted_fields.survey_number == "12/4"
    assert result.human_review_required is True
