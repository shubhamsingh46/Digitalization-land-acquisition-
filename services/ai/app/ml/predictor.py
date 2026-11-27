from __future__ import annotations

from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.metrics import (
    accuracy_score,
    balanced_accuracy_score,
    f1_score,
    mean_absolute_error,
    mean_squared_error,
    precision_score,
    recall_score,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

from app.ml.dataset import FEATURE_COLUMNS, NUMERIC_FEATURES, TARGET_COLUMNS, generate_synthetic_dataset

MODEL_VERSION = "synthetic-random-forest-v1"
RISK_LABELS = ["low", "moderate", "high"]


def _preprocessor() -> ColumnTransformer:
    return ColumnTransformer(
        transformers=[
            ("project_type", OneHotEncoder(handle_unknown="ignore"), ["project_type"]),
            ("numeric", "passthrough", NUMERIC_FEATURES),
        ],
        remainder="drop",
    )


def train_model(frame: pd.DataFrame, seed: int = 117) -> tuple[dict[str, Any], dict[str, float]]:
    """Split before fitting; targets are never included in feature matrices."""
    missing = set(FEATURE_COLUMNS + TARGET_COLUMNS) - set(frame.columns)
    if missing:
        raise ValueError(f"Training data is missing required columns: {sorted(missing)}")
    X = frame.loc[:, FEATURE_COLUMNS]
    y_risk = frame["delay_risk_category"]
    y_days = frame["delay_days"].astype(float)
    X_train, X_test, y_risk_train, y_risk_test, y_days_train, y_days_test = train_test_split(
        X,
        y_risk,
        y_days,
        test_size=0.25,
        random_state=seed,
        stratify=y_risk,
    )

    classifier = Pipeline(
        [
            ("preprocessor", _preprocessor()),
            (
                "model",
                RandomForestClassifier(
                    n_estimators=120,
                    min_samples_leaf=3,
                    class_weight="balanced_subsample",
                    random_state=seed,
                    n_jobs=1,
                ),
            ),
        ]
    )
    regressor = Pipeline(
        [
            ("preprocessor", _preprocessor()),
            (
                "model",
                RandomForestRegressor(
                    n_estimators=120,
                    min_samples_leaf=3,
                    random_state=seed,
                    n_jobs=1,
                ),
            ),
        ]
    )
    classifier.fit(X_train, y_risk_train)
    regressor.fit(X_train, y_days_train)

    predicted_risk = classifier.predict(X_test)
    predicted_days = regressor.predict(X_test)
    metrics = {
        "holdout_rows": float(len(X_test)),
        "accuracy": float(accuracy_score(y_risk_test, predicted_risk)),
        "balanced_accuracy": float(balanced_accuracy_score(y_risk_test, predicted_risk)),
        "macro_f1": float(f1_score(y_risk_test, predicted_risk, average="macro")),
        "macro_precision": float(precision_score(y_risk_test, predicted_risk, average="macro", zero_division=0)),
        "macro_recall": float(recall_score(y_risk_test, predicted_risk, average="macro", zero_division=0)),
        "delay_mae_days": float(mean_absolute_error(y_days_test, predicted_days)),
        "delay_rmse_days": float(np.sqrt(mean_squared_error(y_days_test, predicted_days))),
    }
    bundle = {
        "classifier": classifier,
        "regressor": regressor,
        "feature_columns": FEATURE_COLUMNS,
        "model_version": MODEL_VERSION,
        "synthetic_demo": True,
        "training_rows": int(len(X_train)),
        "metrics": metrics,
    }
    return bundle, metrics


def save_model(bundle: dict[str, Any], model_path: Path) -> None:
    model_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(bundle, model_path, compress=3)


def load_model(model_path: Path) -> dict[str, Any]:
    if not model_path.is_file():
        raise FileNotFoundError("Delay model is not trained. Run `python -m app.ml.train` first.")
    bundle = joblib.load(model_path)
    if bundle.get("model_version") != MODEL_VERSION or bundle.get("synthetic_demo") is not True:
        raise ValueError("Delay model artifact metadata is invalid or unsupported.")
    return bundle


def predict_delay(bundle: dict[str, Any], features: dict[str, Any]) -> dict[str, Any]:
    row = pd.DataFrame([{key: features[key] for key in FEATURE_COLUMNS}])
    classifier: Pipeline = bundle["classifier"]
    regressor: Pipeline = bundle["regressor"]
    risk = str(classifier.predict(row)[0])
    probabilities = classifier.predict_proba(row)[0]
    vote_share = float(max(probabilities))

    transformed = regressor.named_steps["preprocessor"].transform(row)
    tree_predictions = np.array(
        [tree.predict(transformed)[0] for tree in regressor.named_steps["model"].estimators_],
        dtype=float,
    )
    median_days = float(regressor.predict(row)[0])
    duration_range = np.quantile(tree_predictions, [0.1, 0.9])

    model = classifier.named_steps["model"]
    encoded_names = classifier.named_steps["preprocessor"].get_feature_names_out()
    grouped_importance: dict[str, float] = {}
    for encoded_name, importance in zip(encoded_names, model.feature_importances_, strict=True):
        feature = str(encoded_name)
        if feature.startswith("project_type__"):
            feature = "project_type"
        else:
            feature = feature.replace("numeric__", "")
        grouped_importance[feature] = grouped_importance.get(feature, 0.0) + float(importance)
    global_importance = [
        {"feature": feature, "importance": round(value, 4)}
        for feature, value in sorted(grouped_importance.items(), key=lambda item: item[1], reverse=True)[:5]
    ]

    observed_factors: list[dict[str, str]] = []
    if features["pending_approvals"] >= 3:
        observed_factors.append({"factor": "pending_approvals", "observation": f"{features['pending_approvals']} approvals are pending."})
    if features["compensation_completion_percent"] < 70:
        observed_factors.append({"factor": "compensation_completion_percent", "observation": f"Assessment completion is {features['compensation_completion_percent']}%."})
    if features["documentation_completion_percent"] < 70:
        observed_factors.append({"factor": "documentation_completion_percent", "observation": f"Verified documentation completion is {features['documentation_completion_percent']}%."})
    if features["workflow_stages_pending"] >= 3:
        observed_factors.append({"factor": "workflow_stages_pending", "observation": f"{features['workflow_stages_pending']} workflow stages are marked pending."})
    if features["affected_parcels"] >= 100:
        observed_factors.append({"factor": "affected_parcels", "observation": f"The project includes {features['affected_parcels']} affected parcels."})

    return {
        "delay_risk_category": risk,
        "predicted_delay_days": max(0, int(round(median_days))),
        "predicted_delay_range_days": {
            "lower": max(0, int(round(float(duration_range[0])))),
            "upper": max(0, int(round(float(duration_range[1])))),
        },
        "confidence": {
            "model_vote_share": round(vote_share, 3),
            "interpretation": "Uncalibrated random-forest vote share; not a calibrated probability or guarantee.",
            "duration_uncertainty": "10th–90th percentile of individual forest tree predictions; not a calibrated interval.",
        },
        "observed_factors": observed_factors,
        "global_feature_importance": global_importance,
        "model_version": bundle["model_version"],
        "synthetic_demo": True,
        "evaluation_metrics": bundle["metrics"],
        "advisory_notice": "Demonstration estimate only. Synthetic training data is not validated for operational decisions.",
    }
