from __future__ import annotations

import pytest

from app.ml.dataset import FEATURE_COLUMNS, TARGET_COLUMNS, generate_synthetic_dataset
from app.ml.predictor import predict_delay, train_model
from app.schemas import DelayPredictionRequest


def test_synthetic_dataset_is_reproducible_and_keeps_targets_out_of_features():
    first = generate_synthetic_dataset(rows=400, seed=42)
    second = generate_synthetic_dataset(rows=400, seed=42)

    assert first.equals(second)
    assert first.attrs["synthetic"] is True
    assert set(FEATURE_COLUMNS).isdisjoint(TARGET_COLUMNS)
    assert set(FEATURE_COLUMNS + TARGET_COLUMNS).issubset(first.columns)


def test_training_reports_holdout_classification_and_regression_metrics(trained_bundle):
    metrics = trained_bundle["metrics"]

    assert trained_bundle["synthetic_demo"] is True
    assert 0 <= metrics["accuracy"] <= 1
    assert 0 <= metrics["balanced_accuracy"] <= 1
    assert 0 <= metrics["macro_f1"] <= 1
    assert metrics["holdout_rows"] > 0
    assert metrics["delay_mae_days"] >= 0
    assert metrics["delay_rmse_days"] >= metrics["delay_mae_days"]


def test_prediction_is_advisory_and_reports_uncertainty(trained_bundle):
    features = {
        "project_type": "highway",
        "required_land_area_acres": 320.5,
        "affected_parcels": 120,
        "pending_approvals": 4,
        "compensation_completion_percent": 38,
        "documentation_completion_percent": 42,
        "workflow_stages_pending": 5,
        "historical_processing_duration_days": 210,
    }

    result = predict_delay(trained_bundle, features)

    assert result["delay_risk_category"] in {"low", "moderate", "high"}
    assert result["predicted_delay_days"] >= 0
    assert result["predicted_delay_range_days"]["lower"] <= result["predicted_delay_range_days"]["upper"]
    assert "Uncalibrated" in result["confidence"]["interpretation"]
    assert result["synthetic_demo"] is True
    assert result["observed_factors"]
    assert "not validated" in result["advisory_notice"]


def test_delay_schema_rejects_out_of_range_and_extra_features():
    base = {
        "project_type": "rail",
        "required_land_area_acres": 10,
        "affected_parcels": 4,
        "pending_approvals": 1,
        "compensation_completion_percent": 50,
        "documentation_completion_percent": 80,
        "workflow_stages_pending": 2,
        "historical_processing_duration_days": 60,
    }
    assert DelayPredictionRequest.model_validate(base)
    with pytest.raises(Exception):
        DelayPredictionRequest.model_validate({**base, "compensation_completion_percent": 140})
    with pytest.raises(Exception):
        DelayPredictionRequest.model_validate({**base, "future_leakage_column": 1})
