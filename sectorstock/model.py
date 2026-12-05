from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from io import BytesIO

import joblib
import numpy as np
import pandas as pd
from sklearn.impute import SimpleImputer
from sklearn.ensemble import HistGradientBoostingClassifier, HistGradientBoostingRegressor
from sklearn.linear_model import LinearRegression, LogisticRegression
from sklearn.metrics import accuracy_score, balanced_accuracy_score, mean_absolute_error, mean_squared_error
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.multioutput import MultiOutputRegressor, MultiOutputClassifier

from sectorstock.features import FEATURE_COLUMNS, build_features
from sectorstock.pipeline import read_silver
from sectorstock.storage import DataStore

HORIZONS = tuple(range(1, 21))
SECTORS = ("Financials", "Healthcare", "Consumer Non-Cyclicals", "Properties and Real Estate", "Consumer Cyclicals")
STATE_FILE = "metadata/model_registry.json"
MODEL_RETENTION_DAYS = 30


def _pipeline(estimator, *, scale: bool = True):
    steps = [("imputer", SimpleImputer(strategy="median"))]
    if scale:
        steps.append(("scale", StandardScaler()))
    steps.append(("model", estimator))
    return Pipeline(steps)


def _hist_regressor():
    return HistGradientBoostingRegressor(
        max_iter=200, learning_rate=0.05, max_leaf_nodes=15,
        l2_regularization=1.0, early_stopping=False, random_state=42,
    )


def _hist_classifier():
    return HistGradientBoostingClassifier(
        max_iter=200, learning_rate=0.05, max_leaf_nodes=15,
        l2_regularization=1.0, early_stopping=False, random_state=42,
    )


def _registry(store: DataStore) -> dict:
    try:
        return json.loads(store.read("gold", STATE_FILE).decode("utf-8"))
    except Exception:
        return {"models": {}}


def _cleanup_expired_models(store: DataStore, registry: dict) -> list[str]:
    """Remove expired model versions after a successful retrain, preserving active artifacts."""
    active = {state.get("model") for key, state in registry.get("models", {}).items()
              if key.endswith("|1-20d") and state.get("model")}
    cutoff = datetime.now(timezone.utc) - timedelta(days=MODEL_RETENTION_DAYS)
    removed = []
    for name in store.list("gold", "models/"):
        if not name.endswith(".joblib") or name in active:
            continue
        if store.is_azure:
            modified = store.service.get_blob_client(store._container("gold"), name).get_blob_properties().last_modified
            if modified.tzinfo is None:
                modified = modified.replace(tzinfo=timezone.utc)
        else:
            modified = datetime.fromtimestamp((store.root / "gold" / name).stat().st_mtime, tz=timezone.utc)
        if modified < cutoff:
            store.delete("gold", name)
            removed.append(name)
    return removed


def _rows(sector: str) -> pd.DataFrame:
    frame = build_features(read_silver(), horizons=HORIZONS)
    targets = [f"future_return_{h}d" for h in HORIZONS] + [f"future_up_{h}d" for h in HORIZONS]
    frame = frame[(frame.sector == sector)].dropna(subset=FEATURE_COLUMNS + targets).copy()
    for horizon in HORIZONS:
        frame[f"future_up_{horizon}d"] = frame[f"future_up_{horizon}d"].astype(int)
    return frame


def _evaluate(frame: pd.DataFrame) -> tuple[dict, dict]:
    dates = sorted(frame.trade_date.drop_duplicates())
    if len(dates) < max(60, max(HORIZONS) * 3):
        raise ValueError(f"{frame.sector.iloc[0]}: insufficient dated observations for evaluation")
    split_idx = int(len(dates) * .8)
    test_start = dates[split_idx]
    # Purge the H trading sessions directly before holdout so training labels cannot cross the split.
    train_end = dates[max(0, split_idx - max(HORIZONS))]
    train = frame[frame.trade_date < train_end]
    test = frame[frame.trade_date >= test_start]
    y_returns = [f"future_return_{h}d" for h in HORIZONS]
    y_directions = [f"future_up_{h}d" for h in HORIZONS]
    if train.empty or test.empty or any(train[col].nunique() < 2 for col in y_directions):
        raise ValueError("Chronological split lacks enough rows or both direction classes for every horizon")
    models = {
        "linear": _pipeline(MultiOutputRegressor(LinearRegression())),
        "logistic": _pipeline(MultiOutputClassifier(LogisticRegression(max_iter=1500, class_weight="balanced", random_state=42))),
        "hist_regressor": _pipeline(MultiOutputRegressor(_hist_regressor()), scale=False),
        "hist_classifier": _pipeline(MultiOutputClassifier(_hist_classifier()), scale=False),
    }
    for key, target in (("linear", y_returns), ("logistic", y_directions), ("hist_regressor", y_returns), ("hist_classifier", y_directions)):
        models[key].fit(train[FEATURE_COLUMNS], train[target])
    return_hat = models["linear"].predict(test[FEATURE_COLUMNS])
    log_probs = models["logistic"].predict_proba(test[FEATURE_COLUMNS])
    hist_return_hat = models["hist_regressor"].predict(test[FEATURE_COLUMNS])
    hist_probs = models["hist_classifier"].predict_proba(test[FEATURE_COLUMNS])
    metrics = {"sector": str(frame.sector.iloc[0]), "horizons_trading_days": list(HORIZONS),
               "train_rows": int(len(train)), "test_rows": int(len(test)),
               "train_through": pd.Timestamp(train.trade_date.max()).date().isoformat(),
               "test_from": pd.Timestamp(test.trade_date.min()).date().isoformat()}
    for i, horizon in enumerate(HORIZONS):
        actual_r, actual_d = test[y_returns[i]].to_numpy(), test[y_directions[i]].to_numpy()
        predictions_r = return_hat[:, i]
        predictions_d = (log_probs[i][:, 1] >= .5).astype(int)
        hist_predictions_r = hist_return_hat[:, i]
        hist_predictions_d = (hist_probs[i][:, 1] >= .5).astype(int)
        metrics[f"{horizon}d"] = {"linear_mae_return": float(mean_absolute_error(actual_r, predictions_r)),
                                  "linear_rmse_return": float(np.sqrt(mean_squared_error(actual_r, predictions_r))),
                                  "logistic_accuracy": float(accuracy_score(actual_d, predictions_d)),
                                  "logistic_balanced_accuracy": float(balanced_accuracy_score(actual_d, predictions_d)),
                                  "hist_gradient_boosting_regressor_mae_return": float(mean_absolute_error(actual_r, hist_predictions_r)),
                                  "hist_gradient_boosting_regressor_rmse_return": float(np.sqrt(mean_squared_error(actual_r, hist_predictions_r))),
                                  "hist_gradient_boosting_classifier_accuracy": float(accuracy_score(actual_d, hist_predictions_d)),
                                  "hist_gradient_boosting_classifier_balanced_accuracy": float(balanced_accuracy_score(actual_d, hist_predictions_d)),
                                  "test_up_rate": float(actual_d.mean())}
    return metrics, models


def train_models(*, force: bool = False) -> dict:
    store = DataStore()
    source = read_silver()
    registry = _registry(store)
    result, states = [], registry.setdefault("models", {})
    for sector in sorted(source.sector.unique()):
        sector_dates = pd.to_datetime(source.loc[source.sector == sector, "trade_date"]).dropna().dt.normalize().drop_duplicates().sort_values()
        trained_through = pd.Timestamp(sector_dates.iloc[-1]).date().isoformat()
        key = f"{sector}|1-20d"
        prior = states.get(key, {})
        prior_date = pd.to_datetime(prior.get("trained_through"), errors="coerce") if prior.get("trained_through") else pd.NaT
        new_sessions = int((sector_dates > prior_date).sum()) if not pd.isna(prior_date) else None
        if prior and not force and prior.get("trained_through") == trained_through and new_sessions is not None and new_sessions < 2:
            status = "skipped_no_new_date" if new_sessions == 0 else "skipped_waiting_for_two_new_sessions"
            result.append({"sector": sector, "status": status, "new_sessions": new_sessions, "trained_through": trained_through, "version": prior["version"]})
            continue
        frame = _rows(sector)
        metrics, evaluated = _evaluate(frame)
        slug = sector.lower().replace(" ", "_").replace("-", "_")
        version = int(prior.get("version", 0)) + 1
        artifact = f"models/{slug}_multioutput_1-20d_v{version}.joblib"
        payload = {"models": evaluated, "features": FEATURE_COLUMNS, "sector": sector, "horizons": HORIZONS, "version": version,
                   "kind": "multioutput_regression_and_classification"}
        buff = BytesIO(); joblib.dump(payload, buff); store.write("gold", artifact, buff.getvalue())
        metrics_name = f"metrics/{slug}_multioutput_1-20d_v{version}.json"
        store.write("gold", metrics_name, json.dumps(metrics, indent=2).encode(), "application/json")
        states[key] = {"version": version, "model": artifact, "trained_through": trained_through,
                       "rows": int(len(frame)), "metrics": metrics_name, "horizons": list(HORIZONS)}
        result.append({"sector": sector, "status": "trained", "version": version, "artifact": artifact, "metrics": metrics})
    registry["updated_at"] = pd.Timestamp.now(tz="UTC").isoformat()
    store.write("gold", STATE_FILE, json.dumps(registry, indent=2).encode(), "application/json")
    removed = _cleanup_expired_models(store, registry)
    return {"status": "complete", "models": result, "expired_joblib_removed": len(removed),
            "retention_days": MODEL_RETENTION_DAYS}


def score_latest() -> dict:
    store = DataStore()
    registry = _registry(store).get("models", {})
    if not registry:
        raise ValueError("Belum ada model; jalankan retrain setelah Silver tersedia.")
    latest = build_features(read_silver(), horizons=HORIZONS).sort_values("trade_date").groupby("ticker", as_index=False).tail(1)
    scored = []
    for row in latest.to_dict("records"):
        key = f"{row['sector']}|1-20d"
        state = registry.get(key)
        if not state:
            raise ValueError(f"Belum ada model multi-output untuk {key}; jalankan retrain.")
        payload = joblib.load(BytesIO(store.read("gold", state["model"])))
        x = pd.DataFrame([{col: row[col] for col in FEATURE_COLUMNS}])
        models = payload["models"]
        linear = models["linear"].predict(x)[0]
        logistic = [est.predict_proba(x)[0, 1] for est in models["logistic"].named_steps["model"].estimators_]
        hist_return = models["hist_regressor"].predict(x)[0]
        hist_probability = [est.predict_proba(x)[0, 1] for est in models["hist_classifier"].named_steps["model"].estimators_]
        for idx, horizon in enumerate(HORIZONS):
            probability_up, hist_probability_up = float(logistic[idx]), float(hist_probability[idx])
            predicted_return, hist_predicted_return = float(linear[idx]), float(hist_return[idx])
            scored.append({"ticker": row["ticker"], "sector": row["sector"], "as_of": pd.Timestamp(row["trade_date"]).date().isoformat(),
                           "horizon_trading_days": horizon, "predicted_return": predicted_return,
                           "probability_up": probability_up, "predicted_direction": "UP" if probability_up >= .5 else "DOWN_OR_FLAT",
                           "predicted_return_histgb": hist_predicted_return,
                           "probability_up_histgb": hist_probability_up,
                           "predicted_direction_histgb": "UP" if hist_probability_up >= .5 else "DOWN_OR_FLAT",
                           "model_version": state["version"], "boosting_model_version": state["version"]})
    output = pd.DataFrame(scored)
    archive_name = "stocks/predictions_history.csv"
    if archive_name in store.list("gold", archive_name):
        history = pd.read_csv(BytesIO(store.read("gold", archive_name)))
        output = pd.concat([history, output], ignore_index=True)
    output = output.drop_duplicates(["ticker", "as_of", "horizon_trading_days"], keep="last")
    store.write("gold", archive_name, output.to_csv(index=False).encode(), "text/csv")
    latest_output = pd.DataFrame(scored)
    store.write_parquet("gold", "stocks/predictions_latest.parquet", latest_output)
    store.write("gold", "stocks/predictions_latest.csv", latest_output.to_csv(index=False).encode(), "text/csv")
    return {"status": "scored", "rows": len(latest_output), "ticker_count": int(latest_output.ticker.nunique()),
            "as_of": latest_output.as_of.max(), "history_rows": int(len(output))}

