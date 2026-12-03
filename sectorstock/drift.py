from __future__ import annotations

import json
from io import BytesIO

import numpy as np
import pandas as pd
from scipy.stats import ks_2samp
from sklearn.metrics import balanced_accuracy_score

from sectorstock.features import FEATURE_COLUMNS, build_features
from sectorstock.pipeline import read_silver
from sectorstock.storage import DataStore

# Compare the latest 20 market sessions with the 252 sessions immediately before.
CURRENT_SESSIONS = 20
REFERENCE_SESSIONS = 252
PSI_WARNING = 0.20
PSI_HIGH = 0.25
KS_P_VALUE = 0.05


def _psi(reference: np.ndarray, current: np.ndarray, bins: int = 10) -> float:
    """Population Stability Index using reference quantile bins."""
    edges = np.unique(np.quantile(reference, np.linspace(0, 1, bins + 1)))
    if len(edges) < 2:
        return 0.0 if np.allclose(reference, current) else float("inf")
    edges[0], edges[-1] = -np.inf, np.inf
    ref_counts = np.histogram(reference, bins=edges)[0].astype(float)
    cur_counts = np.histogram(current, bins=edges)[0].astype(float)
    ref_pct = np.clip(ref_counts / ref_counts.sum(), 1e-6, None)
    cur_pct = np.clip(cur_counts / cur_counts.sum(), 1e-6, None)
    return float(np.sum((cur_pct - ref_pct) * np.log(cur_pct / ref_pct)))


def _benjamini_hochberg(p_values: list[float]) -> list[float]:
    """Adjust p-values across tested sector-feature pairs to limit false alarms."""
    values = np.asarray(p_values, dtype=float)
    order = np.argsort(values)
    adjusted = np.empty_like(values)
    running = 1.0
    count = len(values)
    for rank_index in range(count - 1, -1, -1):
        original_index = order[rank_index]
        rank = rank_index + 1
        running = min(running, values[original_index] * count / rank)
        adjusted[original_index] = min(running, 1.0)
    return adjusted.tolist()


def detect_feature_drift() -> dict:
    """Compare recent feature distributions against the immediately prior year."""
    frame = build_features(read_silver()).sort_values(["trade_date", "ticker"])
    dates = sorted(pd.to_datetime(frame.trade_date).dropna().unique())
    needed = CURRENT_SESSIONS + REFERENCE_SESSIONS
    if len(dates) < needed:
        raise ValueError(f"Drift check needs {needed} distinct sessions; found {len(dates)}")
    current_dates = dates[-CURRENT_SESSIONS:]
    reference_dates = dates[-needed:-CURRENT_SESSIONS]
    current_start = pd.Timestamp(current_dates[0]).date().isoformat()
    current_end = pd.Timestamp(current_dates[-1]).date().isoformat()
    reference_start = pd.Timestamp(reference_dates[0]).date().isoformat()
    reference_end = pd.Timestamp(reference_dates[-1]).date().isoformat()
    rows = []
    for sector, sector_frame in frame.groupby("sector", sort=True):
        ref_frame = sector_frame[sector_frame.trade_date.isin(reference_dates)]
        cur_frame = sector_frame[sector_frame.trade_date.isin(current_dates)]
        for feature in FEATURE_COLUMNS:
            ref = pd.to_numeric(ref_frame[feature], errors="coerce").replace([np.inf, -np.inf], np.nan).dropna().to_numpy()
            cur = pd.to_numeric(cur_frame[feature], errors="coerce").replace([np.inf, -np.inf], np.nan).dropna().to_numpy()
            if len(ref) < 30 or len(cur) < 30:
                rows.append({"sector": sector, "feature": feature, "reference_rows": len(ref), "current_rows": len(cur),
                             "psi": None, "ks_statistic": None, "ks_p_value": None, "status": "insufficient_data"})
                continue
            psi = _psi(ref, cur)
            ks = ks_2samp(ref, cur, method="auto")
            rows.append({"sector": sector, "feature": feature, "reference_rows": len(ref), "current_rows": len(cur),
                         "psi": psi, "ks_statistic": float(ks.statistic), "ks_p_value": float(ks.pvalue),
                         "ks_p_adjusted": None})
    report = pd.DataFrame(rows)
    tested = report.ks_p_value.notna()
    if tested.any():
        report.loc[tested, "ks_p_adjusted"] = _benjamini_hochberg(report.loc[tested, "ks_p_value"].astype(float).tolist())
    psi_warning = report.psi.ge(PSI_WARNING).fillna(False)
    ks_warning = report.ks_p_adjusted.lt(KS_P_VALUE).fillna(False)
    report["severity"] = np.where(report.psi.ge(PSI_HIGH).fillna(False), "high",
                                  np.where(psi_warning | ks_warning, "warning", "none"))
    enough_data = report.status.ne("insufficient_data") if "status" in report else report.ks_p_value.notna()
    report["status"] = np.where(~enough_data, "insufficient_data",
                                 np.where(psi_warning | ks_warning, "drift_detected", "stable"))
    detected = int(report.status.eq("drift_detected").sum())
    summary = {"status": "drift_detected" if detected else "no_drift_detected",
               "drifted_sector_features": detected, "checked_sector_features": int(len(report)),
               "reference_sessions": REFERENCE_SESSIONS, "current_sessions": CURRENT_SESSIONS,
               "reference_from": reference_start, "reference_through": reference_end,
               "current_from": current_start, "current_through": current_end,
               "thresholds": {"psi_warning": PSI_WARNING, "psi_high": PSI_HIGH,
                              "ks_benjamini_hochberg_adjusted_p_value": KS_P_VALUE},
               "note": "Feature drift is a warning; validate data quality and realized model performance before retraining."}
    store = DataStore()
    store.write("gold", "reports/feature_drift_latest.csv", report.to_csv(index=False).encode(), "text/csv")
    store.write("gold", "reports/feature_drift_latest.json", json.dumps(summary, indent=2).encode(), "application/json")
    return {**summary, "report_csv": "gold/reports/feature_drift_latest.csv",
            "report_json": "gold/reports/feature_drift_latest.json"}


def evaluate_realized_performance() -> dict:
    """Evaluate archived forecasts only after their forward outcomes are available."""
    store = DataStore()
    archive_name = "stocks/predictions_history.csv"
    if archive_name not in store.list("gold", archive_name):
        latest_name = "stocks/predictions_latest.csv"
        if latest_name not in store.list("gold", latest_name):
            summary = {"status": "no_forecast_history", "evaluated_forecasts": 0,
                       "note": "Run score to create forecasts; performance can be assessed after their full horizons mature."}
            store.write("gold", "reports/realized_performance_latest.json", json.dumps(summary, indent=2).encode(), "application/json")
            return summary
        # Preserve the already-issued latest forecast as the first genuine monitoring observation.
        store.write("gold", archive_name, store.read("gold", latest_name), "text/csv")
    predictions = pd.read_csv(BytesIO(store.read("gold", archive_name)))
    predictions["as_of"] = pd.to_datetime(predictions["as_of"], errors="coerce").dt.normalize()
    actuals = build_features(read_silver()).rename(columns={"trade_date": "as_of"})
    actuals["as_of"] = pd.to_datetime(actuals["as_of"], errors="coerce").dt.normalize()
    records = []
    for horizon in sorted(pd.to_numeric(predictions.horizon_trading_days, errors="coerce").dropna().astype(int).unique()):
        outcome_cols = [f"future_return_{horizon}d", f"future_up_{horizon}d"]
        realized = actuals[["ticker", "as_of", *outcome_cols]].rename(
            columns={outcome_cols[0]: "actual_return", outcome_cols[1]: "actual_up"})
        cohort = predictions[pd.to_numeric(predictions.horizon_trading_days, errors="coerce").eq(horizon)].merge(
            realized, on=["ticker", "as_of"], how="inner").dropna(subset=["actual_return", "actual_up"])
        if cohort.empty:
            continue
        cohort["actual_up"] = cohort.actual_up.astype(int)
        for sector, sector_rows in cohort.groupby("sector", sort=True):
            for family, return_col, direction_col in (
                ("linear_logistic", "predicted_return", "predicted_direction"),
                ("hist_gradient_boosting", "predicted_return_histgb", "predicted_direction_histgb"),
            ):
                predicted_return = pd.to_numeric(sector_rows[return_col], errors="coerce")
                valid_return = predicted_return.notna()
                predicted_up = sector_rows[direction_col].astype(str).eq("UP").astype(int)
                records.append({"sector": sector, "horizon_trading_days": int(horizon), "model_pair": family,
                                "forecasts_evaluated": int(len(sector_rows)),
                                "actual_from": sector_rows.as_of.min().date().isoformat(),
                                "actual_through": sector_rows.as_of.max().date().isoformat(),
                                "return_mae": float(np.mean(np.abs(predicted_return[valid_return] - sector_rows.loc[valid_return, "actual_return"]))) if valid_return.any() else None,
                                "direction_balanced_accuracy": float(balanced_accuracy_score(
                                    sector_rows.actual_up, predicted_up)) if sector_rows.actual_up.nunique() > 1 else None})
    report = pd.DataFrame(records)
    if report.empty:
        summary = {"status": "no_mature_forecasts", "evaluated_forecasts": 0,
                   "note": "Forecast history is saved; wait until forecasts have actual prices for their full 3/5/7-session horizons."}
    else:
        store.write("gold", "reports/realized_performance_latest.csv", report.to_csv(index=False).encode(), "text/csv")
        summary = {"status": "evaluated", "evaluated_forecasts": int(report.forecasts_evaluated.sum()),
                   "sector_horizon_model_pairs": int(len(report)),
                   "actual_from": str(report.actual_from.min()), "actual_through": str(report.actual_through.max()),
                   "report_csv": "gold/reports/realized_performance_latest.csv"}
    store.write("gold", "reports/realized_performance_latest.json", json.dumps(summary, indent=2).encode(), "application/json")
    return summary
