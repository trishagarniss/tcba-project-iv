from __future__ import annotations

import json
from datetime import datetime, timezone
from io import BytesIO

import pandas as pd

from sectorstock.pipeline import read_silver
from sectorstock.storage import DataStore
from sectorstock.universe import load_universe


def _records(frame: pd.DataFrame) -> list[dict]:
    """Convert a frame to strict JSON-compatible records (NaN becomes null)."""
    return json.loads(frame.to_json(orient="records", date_format="iso"))


def _read_json_if_present(store: DataStore, name: str):
    if name not in store.list("gold", name):
        return None
    return json.loads(store.read("gold", name).decode("utf-8"))


def dashboard_payload() -> dict:
    """Build the public dashboard response from the current Silver and Gold data."""
    store = DataStore()
    prediction_name = "stocks/predictions_latest.csv"
    if prediction_name not in store.list("gold", prediction_name):
        raise ValueError("Prediksi Gold belum tersedia; jalankan tahap score terlebih dahulu.")

    predictions = pd.read_csv(BytesIO(store.read("gold", prediction_name))).fillna("")
    if predictions.empty or "as_of" not in predictions:
        raise ValueError("File prediksi Gold kosong atau formatnya tidak valid.")

    history_name = "stocks/predictions_history.csv"
    prediction_history = []
    if history_name in store.list("gold", history_name):
        history = pd.read_csv(BytesIO(store.read("gold", history_name))).fillna("")
        prediction_history = _records(history)

    prices = read_silver()
    prices["trade_date"] = pd.to_datetime(prices["trade_date"], errors="coerce")
    prices = prices.dropna(subset=["trade_date"]).sort_values(["ticker", "trade_date"])
    prices = prices.groupby("ticker", sort=False).tail(90)
    price_columns = ["ticker", "trade_date", "open", "high", "low", "close", "adj_close", "volume"]
    prices_export = prices[price_columns].rename(columns={"trade_date": "date"}).copy()
    prices_export["date"] = prices_export["date"].dt.strftime("%Y-%m-%d")
    for column in ("open", "high", "low", "close", "adj_close"):
        prices_export[column] = pd.to_numeric(prices_export[column], errors="coerce").round(2)
    prices_export["volume"] = pd.to_numeric(prices_export["volume"], errors="coerce").fillna(0).astype("int64")

    drift_features_name = "reports/feature_drift_latest.csv"
    drift_features = []
    if drift_features_name in store.list("gold", drift_features_name):
        drift_frame = pd.read_csv(BytesIO(store.read("gold", drift_features_name))).fillna("")
        drift_features = _records(drift_frame)

    model_evaluations = []
    for name in store.list("gold", "metrics/"):
        if name.endswith("_comparison.json"):
            model_evaluations.append(json.loads(store.read("gold", name).decode("utf-8")))
        elif "_multioutput_1-20d_" in name and name.endswith(".json"):
            report = json.loads(store.read("gold", name).decode("utf-8"))
            for horizon, values in ((key, value) for key, value in report.items() if key.endswith("d") and isinstance(value, dict)):
                days = int(horizon[:-1])
                model_evaluations.append({"sector": report["sector"], "horizon_trading_days": days,
                    "train_rows": report.get("train_rows"), "test_rows": report.get("test_rows"),
                    "linear_mae_return": values.get("linear_mae_return"),
                    "hist_gradient_boosting_regressor_mae_return": values.get("hist_gradient_boosting_regressor_mae_return"),
                    "logistic_accuracy": values.get("logistic_accuracy"),
                    "logistic_balanced_accuracy": values.get("logistic_balanced_accuracy"),
                    "hist_gradient_boosting_classifier_accuracy": values.get("hist_gradient_boosting_classifier_accuracy"),
                    "hist_gradient_boosting_classifier_balanced_accuracy": values.get("hist_gradient_boosting_classifier_balanced_accuracy")})

    registry = _read_json_if_present(store, "metadata/model_registry.json") or {}
    return {
        "as_of": str(predictions["as_of"].max()),
        "updated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "data_mode": "api",
        "tickers": _records(load_universe().fillna("")),
        "predictions": _records(predictions),
        "prediction_history": prediction_history,
        "prices": _records(prices_export),
        "drift": _read_json_if_present(store, "reports/feature_drift_latest.json"),
        "performance": _read_json_if_present(store, "reports/realized_performance_latest.json"),
        "drift_features": drift_features,
        "model_evaluations": model_evaluations,
        "model_registry_updated_at": registry.get("updated_at"),
    }
