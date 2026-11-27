from __future__ import annotations

import numpy as np
import pandas as pd

FEATURE_COLUMNS = [
    "project_type",
    "required_land_area_acres",
    "affected_parcels",
    "pending_approvals",
    "compensation_completion_percent",
    "documentation_completion_percent",
    "workflow_stages_pending",
    "historical_processing_duration_days",
]
NUMERIC_FEATURES = [feature for feature in FEATURE_COLUMNS if feature != "project_type"]
TARGET_COLUMNS = ["delay_risk_category", "delay_days"]
PROJECT_TYPES = np.array(["highway", "rail", "irrigation", "industrial", "urban", "other"])
TYPE_EFFECT = {"highway": 5, "rail": 10, "irrigation": 8, "industrial": 6, "urban": 4, "other": 0}


def generate_synthetic_dataset(rows: int = 2_400, seed: int = 20_260_816) -> pd.DataFrame:
    """Generate explicitly synthetic records for pipeline demonstration and tests."""
    if rows < 300:
        raise ValueError("At least 300 synthetic rows are needed for the stratified demonstration split.")
    rng = np.random.default_rng(seed)
    project_type = rng.choice(PROJECT_TYPES, size=rows, p=[0.25, 0.15, 0.16, 0.13, 0.18, 0.13])
    area = np.clip(rng.lognormal(mean=2.1, sigma=1.25, size=rows), 0.05, 5_000)
    parcels = np.clip(rng.negative_binomial(n=2, p=0.22, size=rows) + 1, 1, 900)
    pending_approvals = np.clip(rng.poisson(lam=2.3, size=rows), 0, 22)
    compensation = np.clip(rng.beta(2.1, 1.8, size=rows) * 100, 0, 100)
    documentation = np.clip(rng.beta(2.2, 1.9, size=rows) * 100, 0, 100)
    pending_stages = rng.integers(0, 10, size=rows)
    historical_days = np.clip(rng.gamma(shape=2.0, scale=95, size=rows).astype(int), 0, 1_500)

    latent_delay = (
        pending_approvals * 8.5
        + pending_stages * 10.0
        + np.log1p(area) * 4.2
        + np.log1p(parcels) * 3.8
        + (100 - compensation) * 0.28
        + (100 - documentation) * 0.24
        + historical_days * 0.055
        + np.array([TYPE_EFFECT[str(kind)] for kind in project_type])
        + rng.normal(0, 17, size=rows)
    )
    delay_days = np.clip(np.rint(latent_delay * 0.82 - 58), 0, 365).astype(int)
    risk_category = np.select(
        [delay_days < 30, delay_days < 90], ["low", "moderate"], default="high"
    )

    frame = pd.DataFrame(
        {
            "project_type": project_type,
            "required_land_area_acres": np.round(area, 3),
            "affected_parcels": parcels.astype(int),
            "pending_approvals": pending_approvals.astype(int),
            "compensation_completion_percent": np.round(compensation, 1),
            "documentation_completion_percent": np.round(documentation, 1),
            "workflow_stages_pending": pending_stages.astype(int),
            "historical_processing_duration_days": historical_days.astype(int),
            "delay_risk_category": risk_category,
            "delay_days": delay_days,
        }
    )
    frame.attrs["synthetic"] = True
    return frame
