from __future__ import annotations

import pytest

from app.ml.dataset import generate_synthetic_dataset
from app.ml.predictor import train_model


@pytest.fixture(scope="session")
def trained_bundle():
    frame = generate_synthetic_dataset(rows=600, seed=20261107)
    return train_model(frame)[0]
