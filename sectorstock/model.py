from __future__ import annotations

import json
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

from sectorstock.features import FEATURE_COLUMNS, build_features
from sectorstock.pipeline import read_silver
from sectorstock.storage import DataStore

HORIZONS = (3, 5, 7)
SECTORS = ("Financials", "Healthcare", "Consumer Non-Cyclicals", "Properties and Real Estate", "Consumer Cyclicals")
STATE_FILE = "metadata/model_registry.json"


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


def _rows(sector: str, horizon: int) -> pd.DataFrame:
    frame = build_features(read_silver(), horizons=HORIZONS)
    label = f"future_up_{horizon}d"
    target = f"future_return_{horizon}d"
    frame = frame[(frame.sector == sector)].dropna(subset=FEATURE_COLUMNS + [label, target]).copy()
    frame[label] = frame[label].astype(int)
    return frame


def _evaluate(frame: pd.DataFrame, horizon: int) -> tuple[dict, dict]:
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
    hist_reg = _pipeline(_hist_regressor(), scale=False).fit(train[FEATURE_COLUMNS], train[rcol])
    hist_clf = _pipeline(_hist_classifier(), scale=False).fit(train[FEATURE_COLUMNS], train[ycol])
    yhat = lin.predict(test[FEATURE_COLUMNS])
    prob = log.predict_proba(test[FEATURE_COLUMNS])[:, 1]
    pred = (prob >= .5).astype(int)
    hist_yhat = hist_reg.predict(test[FEATURE_COLUMNS])
    hist_prob = hist_clf.predict_proba(test[FEATURE_COLUMNS])[:, 1]
    hist_pred = (hist_prob >= .5).astype(int)
    metrics = {
        "sector": str(frame.sector.iloc[0]), "horizon_trading_days": horizon,
        "train_rows": int(len(train)), "test_rows": int(len(test)),
        "train_through": pd.Timestamp(train.trade_date.max()).date().isoformat(),
        "test_from": pd.Timestamp(test.trade_date.min()).date().isoformat(),
        "linear_mae_return": float(mean_absolute_error(test[rcol], yhat)),
        "linear_rmse_return": float(np.sqrt(mean_squared_error(test[rcol], yhat))),
        "logistic_accuracy": float(accuracy_score(test[ycol], pred)),
        "logistic_balanced_accuracy": float(balanced_accuracy_score(test[ycol], pred)),
        "hist_gradient_boosting_regressor_mae_return": float(mean_absolute_error(test[rcol], hist_yhat)),
        "hist_gradient_boosting_regressor_rmse_return": float(np.sqrt(mean_squared_error(test[rcol], hist_yhat))),
        "hist_gradient_boosting_classifier_accuracy": float(accuracy_score(test[ycol], hist_pred)),
        "hist_gradient_boosting_classifier_balanced_accuracy": float(balanced_accuracy_score(test[ycol], hist_pred)),
        "test_up_rate": float(test[ycol].mean()),
    }
    return metrics, {"linear": lin, "logistic": log, "hist_regressor": hist_reg, "hist_classifier": hist_clf}


def train_models(*, force: bool = False) -> dict:
    store = DataStore()
    source = read_silver()
    registry = _registry(store)
    result, states = [], registry.setdefault("models", {})
    for sector in sorted(source.sector.unique()):
        sector_dates = pd.to_datetime(source.loc[source.sector == sector, "trade_date"]).dropna().dt.normalize().drop_duplicates().sort_values()
        trained_through = pd.Timestamp(sector_dates.iloc[-1]).date().isoformat()
        for horizon in HORIZONS:
            key = f"{sector}|{horizon}d"
            prior = states.get(key, {})
            prior_date = pd.to_datetime(prior.get("trained_through"), errors="coerce") if prior.get("trained_through") else pd.NaT
            new_sessions = int((sector_dates > prior_date).sum()) if not pd.isna(prior_date) else None
            baseline_current = (
                prior.get("trained_through") == trained_through
                and prior.get("linear_model") and prior.get("logistic_model")
            )
            boosting_current = (
                prior.get("boosting_trained_through") == trained_through
                and prior.get("hist_regressor_model") and prior.get("hist_classifier_model")
            )
            if prior and not force and baseline_current and boosting_current and new_sessions is not None and new_sessions < 2:
                status = "skipped_no_new_date" if new_sessions == 0 else "skipped_waiting_for_two_new_sessions"
                result.append({"sector": sector, "horizon": horizon, "status": status,
                               "new_sessions": new_sessions, "trained_through": prior["trained_through"],
                               "version": prior["version"]})
                continue
            frame = _rows(sector, horizon)
            metrics, evaluated = _evaluate(frame, horizon)
            returns, labels = f"future_return_{horizon}d", f"future_up_{horizon}d"
            slug = sector.lower().replace(" ", "_").replace("-", "_")
            version = int(prior.get("version", 0))
            if force or not baseline_current:
                version += 1
                linear = _pipeline(LinearRegression()).fit(frame[FEATURE_COLUMNS], frame[returns])
                logistic = _pipeline(LogisticRegression(max_iter=1500, class_weight="balanced", random_state=42)).fit(frame[FEATURE_COLUMNS], frame[labels])
                lin_name = f"models/{slug}_{horizon}d_linear_v{version}.joblib"
                log_name = f"models/{slug}_{horizon}d_logistic_v{version}.joblib"
                for name, estimator, kind in ((lin_name, linear, "linear"), (log_name, logistic, "logistic")):
                    buff = BytesIO()
                    joblib.dump({"pipeline": estimator, "features": FEATURE_COLUMNS, "sector": sector, "horizon": horizon, "version": version, "kind": kind}, buff)
                    store.write("gold", name, buff.getvalue())
            else:
                lin_name, log_name = prior["linear_model"], prior["logistic_model"]
            boosting_version = int(prior.get("boosting_version", 0))
            if force or not boosting_current:
                boosting_version += 1
                hist_reg = _pipeline(_hist_regressor(), scale=False).fit(frame[FEATURE_COLUMNS], frame[returns])
                hist_clf = _pipeline(_hist_classifier(), scale=False).fit(frame[FEATURE_COLUMNS], frame[labels])
                hist_reg_name = f"models/{slug}_{horizon}d_histgb_regressor_v{boosting_version}.joblib"
                hist_clf_name = f"models/{slug}_{horizon}d_histgb_classifier_v{boosting_version}.joblib"
                model_specs = ((hist_reg_name, hist_reg, "hist_gradient_boosting_regressor", boosting_version),
                               (hist_clf_name, hist_clf, "hist_gradient_boosting_classifier", boosting_version))
            else:
                hist_reg_name, hist_clf_name = prior["hist_regressor_model"], prior["hist_classifier_model"]
                model_specs = ()
            for name, estimator, kind, model_version in model_specs:
                buff = BytesIO()
                joblib.dump({"pipeline": estimator, "features": FEATURE_COLUMNS, "sector": sector, "horizon": horizon, "version": model_version, "kind": kind}, buff)
                store.write("gold", name, buff.getvalue())
            metrics.update({"linear_version": version, "logistic_version": version, "boosting_version": boosting_version})
            comparison_name = f"metrics/{slug}_{horizon}d_linear_v{version}_histgb_v{boosting_version}_comparison.json"
            store.write("gold", comparison_name, json.dumps(metrics, indent=2).encode(), "application/json")
            states[key] = {
                **prior, "version": version, "linear_model": lin_name, "logistic_model": log_name,
                "trained_through": trained_through, "boosting_version": boosting_version,
                "hist_regressor_model": hist_reg_name, "hist_classifier_model": hist_clf_name,
                "boosting_trained_through": trained_through, "rows": int(len(frame)),
                "comparison_metrics": comparison_name,
            }
            result.append({"sector": sector, "horizon": horizon, "status": "trained", "linear_version": version, "boosting_version": boosting_version, "metrics": metrics})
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
            hist_reg_payload = joblib.load(BytesIO(store.read("gold", state["hist_regressor_model"])))
            hist_clf_payload = joblib.load(BytesIO(store.read("gold", state["hist_classifier_model"])))
            x = pd.DataFrame([{col: row[col] for col in FEATURE_COLUMNS}])
            predicted_return = float(lin_payload["pipeline"].predict(x)[0])
            probability_up = float(log_payload["pipeline"].predict_proba(x)[0, 1])
            hist_predicted_return = float(hist_reg_payload["pipeline"].predict(x)[0])
            hist_probability_up = float(hist_clf_payload["pipeline"].predict_proba(x)[0, 1])
            scored.append({"ticker": row["ticker"], "sector": row["sector"], "as_of": pd.Timestamp(row["trade_date"]).date().isoformat(),
                           "horizon_trading_days": horizon, "predicted_return": predicted_return,
                           "probability_up": probability_up, "predicted_direction": "UP" if probability_up >= .5 else "DOWN_OR_FLAT",
                           "predicted_return_histgb": hist_predicted_return,
                           "probability_up_histgb": hist_probability_up,
                           "predicted_direction_histgb": "UP" if hist_probability_up >= .5 else "DOWN_OR_FLAT",
                           "model_version": state["version"], "boosting_model_version": state["boosting_version"]})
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

