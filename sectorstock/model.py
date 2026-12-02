from __future__ import annotations

import json
from io import BytesIO

import joblib
import numpy as np
import pandas as pd
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LinearRegression, LogisticRegression
from sklearn.metrics import accuracy_score, balanced_accuracy_score, mean_absolute_error, mean_squared_error
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from sectorstock.features import FEATURE_COLUMNS, build_features
from sectorstock.pipeline import read_silver
from sectorstock.storage import DataStore

HORIZONS = (5, 7)
SECTORS = ("Financials", "Healthcare", "Consumer Non-Cyclicals", "Properties and Real Estate", "Consumer Cyclicals")
STATE_FILE = "metadata/model_registry.json"


def _pipeline(estimator):
    return Pipeline([("imputer", SimpleImputer(strategy="median")), ("scale", StandardScaler()), ("model", estimator)])


def _registry(store: DataStore) -> dict:
    try:
        return json.loads(store.read("gold", STATE_FILE).decode("utf-8"))
    except Exception:
        return {"models": {}}


def _rows(sector: str, horizon: int) -> pd.DataFrame:
    frame = build_features(read_silver(), horizons=HORIZONS)
    label = f"future_up_{horizon}d"
    target = f"future_return_{horizon}d"
    frame = frame[(frame.sector == sector)].dropna(subset=FEATURE_COLUMNS + [label, target]).copy()
    frame[label] = frame[label].astype(int)
    return frame


def _evaluate(frame: pd.DataFrame, horizon: int) -> tuple[dict, pd.DataFrame, pd.DataFrame]:
    dates = sorted(frame.trade_date.drop_duplicates())
    if len(dates) < max(60, horizon * 3):
        raise ValueError(f"{frame.sector.iloc[0]}: insufficient dated observations for evaluation")
    split_idx = int(len(dates) * .8)
    test_start = dates[split_idx]
    # Purge the H trading sessions directly before holdout so training labels cannot cross the split.
    train_end = dates[max(0, split_idx - horizon)]
    train = frame[frame.trade_date < train_end]
    test = frame[frame.trade_date >= test_start]
    ycol, rcol = f"future_up_{horizon}d", f"future_return_{horizon}d"
    if train.empty or test.empty or train[ycol].nunique() < 2:
        raise ValueError("Chronological split lacks enough rows or both direction classes")
    lin = _pipeline(LinearRegression()).fit(train[FEATURE_COLUMNS], train[rcol])
    log = _pipeline(LogisticRegression(max_iter=1500, class_weight="balanced", random_state=42)).fit(train[FEATURE_COLUMNS], train[ycol])
    yhat = lin.predict(test[FEATURE_COLUMNS])
    prob = log.predict_proba(test[FEATURE_COLUMNS])[:, 1]
    pred = (prob >= .5).astype(int)
    metrics = {
        "sector": str(frame.sector.iloc[0]), "horizon_trading_days": horizon,
        "train_rows": int(len(train)), "test_rows": int(len(test)),
        "train_through": pd.Timestamp(train.trade_date.max()).date().isoformat(),
        "test_from": pd.Timestamp(test.trade_date.min()).date().isoformat(),
        "linear_mae_return": float(mean_absolute_error(test[rcol], yhat)),
        "linear_rmse_return": float(np.sqrt(mean_squared_error(test[rcol], yhat))),
        "logistic_accuracy": float(accuracy_score(test[ycol], pred)),
        "logistic_balanced_accuracy": float(balanced_accuracy_score(test[ycol], pred)),
        "test_up_rate": float(test[ycol].mean()),
    }
    return metrics, lin, log


def train_models(*, force: bool = False) -> dict:
    store = DataStore()
    source = read_silver()
    registry = _registry(store)
    result, states = [], registry.setdefault("models", {})
    trained_through = pd.Timestamp(source.trade_date.max()).date().isoformat()
    for sector in sorted(source.sector.unique()):
        for horizon in HORIZONS:
            key = f"{sector}|{horizon}d"
            prior = states.get(key, {})
            if prior and not force and prior.get("trained_through") == trained_through:
                result.append({"sector": sector, "horizon": horizon, "status": "skipped_no_new_date", "version": prior["version"]})
                continue
            frame = _rows(sector, horizon)
            metrics, linear_eval, logistic_eval = _evaluate(frame, horizon)
            returns, labels = f"future_return_{horizon}d", f"future_up_{horizon}d"
            linear = _pipeline(LinearRegression()).fit(frame[FEATURE_COLUMNS], frame[returns])
            logistic = _pipeline(LogisticRegression(max_iter=1500, class_weight="balanced", random_state=42)).fit(frame[FEATURE_COLUMNS], frame[labels])
            version = int(prior.get("version", 0)) + 1
            slug = sector.lower().replace(" ", "_").replace("-", "_")
            lin_name = f"models/{slug}_{horizon}d_linear_v{version}.joblib"
            log_name = f"models/{slug}_{horizon}d_logistic_v{version}.joblib"
            for name, estimator, kind in ((lin_name, linear, "linear"), (log_name, logistic, "logistic")):
                buff = BytesIO()
                joblib.dump({"pipeline": estimator, "features": FEATURE_COLUMNS, "sector": sector, "horizon": horizon, "version": version, "kind": kind}, buff)
                store.write("gold", name, buff.getvalue())
            metrics["version"] = version
            store.write("gold", f"metrics/{slug}_{horizon}d_v{version}.json", json.dumps(metrics, indent=2).encode(), "application/json")
            states[key] = {"version": version, "linear_model": lin_name, "logistic_model": log_name, "trained_through": trained_through, "rows": int(len(frame)), "metrics": metrics}
            result.append({"sector": sector, "horizon": horizon, "status": "trained", "version": version, "metrics": metrics})
    registry["updated_at"] = pd.Timestamp.now(tz="UTC").isoformat()
    store.write("gold", STATE_FILE, json.dumps(registry, indent=2).encode(), "application/json")
    return {"status": "complete", "models": result}


def score_latest() -> dict:
    store = DataStore()
    registry = _registry(store).get("models", {})
    if not registry:
        raise ValueError("Belum ada model; jalankan retrain setelah Silver tersedia.")
    latest = build_features(read_silver(), horizons=HORIZONS).sort_values("trade_date").groupby("ticker", as_index=False).tail(1)
    scored = []
    for row in latest.to_dict("records"):
        for horizon in HORIZONS:
            key = f"{row['sector']}|{horizon}d"
            state = registry.get(key)
            if not state:
                raise ValueError(f"Belum ada model untuk {key}; jalankan retrain.")
            lin_payload = joblib.load(BytesIO(store.read("gold", state["linear_model"])))
            log_payload = joblib.load(BytesIO(store.read("gold", state["logistic_model"])))
            x = pd.DataFrame([{col: row[col] for col in FEATURE_COLUMNS}])
            predicted_return = float(lin_payload["pipeline"].predict(x)[0])
            probability_up = float(log_payload["pipeline"].predict_proba(x)[0, 1])
            scored.append({"ticker": row["ticker"], "sector": row["sector"], "as_of": pd.Timestamp(row["trade_date"]).date().isoformat(),
                           "horizon_trading_days": horizon, "predicted_return": predicted_return,
                           "probability_up": probability_up, "predicted_direction": "UP" if probability_up >= .5 else "DOWN_OR_FLAT",
                           "model_version": state["version"]})
    output = pd.DataFrame(scored)
    store.write_parquet("gold", "stocks/predictions_latest.parquet", output)
    store.write("gold", "stocks/predictions_latest.csv", output.to_csv(index=False).encode(), "text/csv")
    return {"status": "scored", "rows": len(output), "ticker_count": int(output.ticker.nunique()), "as_of": output.as_of.max()}

