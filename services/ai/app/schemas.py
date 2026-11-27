from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

ProjectType = Literal["highway", "rail", "irrigation", "industrial", "urban", "other"]


class DelayFeatures(BaseModel):
    model_config = ConfigDict(extra="forbid")

    project_type: ProjectType
    required_land_area_acres: float = Field(ge=0.01, le=1_000_000)
    affected_parcels: int = Field(ge=0, le=100_000)
    pending_approvals: int = Field(ge=0, le=1_000)
    compensation_completion_percent: float = Field(ge=0, le=100)
    documentation_completion_percent: float = Field(ge=0, le=100)
    workflow_stages_pending: int = Field(ge=0, le=13)
    historical_processing_duration_days: int = Field(ge=0, le=5_000)


class DelayPredictionRequest(DelayFeatures):
    pass


class ProjectDecisionContext(BaseModel):
    model_config = ConfigDict(extra="forbid")

    project_identifier: str = Field(min_length=2, max_length=40)
    project_name: str = Field(min_length=3, max_length=160)
    state: str = Field(min_length=2, max_length=80)
    district: str = Field(min_length=2, max_length=100)
    current_stage: str = Field(min_length=2, max_length=80)
    project_status: Literal["planned", "in_progress", "on_hold", "completed", "cancelled"]
    delay_features: DelayFeatures


class StructuredDocumentFields(BaseModel):
    document_type: Literal[
        "identity_proof",
        "title_deed",
        "survey_report",
        "compensation_assessment",
        "notification",
        "agreement",
        "unknown",
    ]
    landowner_name: str | None = None
    survey_number: str | None = None
    village: str | None = None
    district: str | None = None
    amount_inr: float | None = Field(default=None, ge=0)
    document_date: str | None = None


class DocumentAnalysisResponse(BaseModel):
    document_type: str
    summary: str = Field(max_length=600)
    extracted_fields: StructuredDocumentFields
    missing_information: list[str]
    extraction_method: str
    analysis_mode: Literal["rules_only", "rules_plus_configured_llm"]
    warnings: list[str] = Field(default_factory=list, max_length=5)
    text_character_count: int = Field(ge=0)
    human_review_required: Literal[True] = True
    advisory_notice: str = "AI extraction can be incomplete or incorrect. An authorized person must verify this document."


class DecisionSupportResponse(BaseModel):
    project_summary: str
    delay_assessment: dict[str, object]
    bottlenecks: list[dict[str, str]]
    suggested_actions: list[dict[str, str]]
    review_notice: str = "Advisory decision support only. Review source records and applicable rules before acting."
    synthetic_model_notice: str = "The delay model is trained on generated demonstration data and is not validated for real projects."
