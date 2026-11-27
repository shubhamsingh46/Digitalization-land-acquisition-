from __future__ import annotations

import json
from datetime import UTC, datetime

from app.config import MODEL_PATH, SYNTHETIC_DATA_PATH
from app.ml.dataset import generate_synthetic_dataset
from app.ml.predictor import MODEL_VERSION, save_model, train_model


def main() -> None:
    frame = generate_synthetic_dataset()
    SYNTHETIC_DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
    frame.to_csv(SYNTHETIC_DATA_PATH, index=False)
    bundle, metrics = train_model(frame)
    bundle["trained_at_utc"] = datetime.now(UTC).isoformat()
    save_model(bundle, MODEL_PATH)

    report = {
        "model_version": MODEL_VERSION,
        "synthetic_demo": True,
        "dataset_rows": len(frame),
        "training_rows": bundle["training_rows"],
        "holdout_rows": int(metrics["holdout_rows"]),
        "split": "75/25 stratified holdout, fixed seed; fitted only on training rows",
        "metrics": metrics,
        "limitations": [
            "All records and target delays are generated from a demonstration formula.",
            "Holdout metrics measure only agreement with that synthetic formula.",
            "Metrics do not establish accuracy for Odisha or real land acquisition projects.",
            "Global feature importance is not causal and tree vote shares are not calibrated probabilities.",
        ],
    }
    report_path = MODEL_PATH.with_name("evaluation_report.json")
    report_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps({"model": str(MODEL_PATH), "dataset": str(SYNTHETIC_DATA_PATH), **report}, indent=2))


if __name__ == "__main__":
    main()
