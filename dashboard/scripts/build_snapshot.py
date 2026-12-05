from __future__ import annotations

import json
from pathlib import Path

import pandas as pd


ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"
PUBLIC = Path(__file__).resolve().parents[1] / "public"


def load_model_evaluations() -> tuple[list[dict], str | None]:
    metrics_dir = DATA / "gold" / "metrics"
    evaluations: list[dict] = []
    if metrics_dir.exists():
        for path in sorted(metrics_dir.glob("*_comparison.json")):
            evaluations.append(json.loads(path.read_text(encoding="utf-8")))
    registry_path = DATA / "gold" / "metadata" / "model_registry.json"
    registry_updated_at = None
    if registry_path.exists():
        registry_updated_at = json.loads(registry_path.read_text(encoding="utf-8")).get("updated_at")
    return evaluations, registry_updated_at


def main() -> None:
    universe = pd.read_csv(ROOT / "configs" / "stock_universe.csv").fillna("")
    predictions = pd.read_csv(DATA / "gold" / "stocks" / "predictions_latest.csv").fillna("")

    pred_history_path = DATA / "gold" / "stocks" / "predictions_history.csv"
    prediction_history = (
        pd.read_csv(pred_history_path).fillna("").to_dict(orient="records")
        if pred_history_path.exists()
        else []
    )

    prices = pd.read_parquet(DATA / "silver" / "stocks" / "ohlcv.parquet")
    prices["trade_date"] = pd.to_datetime(prices["trade_date"])
    prices = prices.sort_values(["ticker", "trade_date"]).groupby("ticker", sort=False).tail(90)

    price_cols = ["ticker", "trade_date", "open", "high", "low", "close", "adj_close", "volume"]
    prices_export = (
        prices[price_cols]
        .rename(columns={"trade_date": "date"})
        .assign(
            date=lambda x: x.date.dt.strftime("%Y-%m-%d"),
            open=lambda x: x.open.round(2),
            high=lambda x: x.high.round(2),
            low=lambda x: x.low.round(2),
            close=lambda x: x.close.round(2),
            adj_close=lambda x: x.adj_close.round(2),
            volume=lambda x: x.volume.fillna(0).astype("int64"),
        )
        .to_dict(orient="records")
    )

    drift_path = DATA / "gold" / "reports" / "feature_drift_latest.json"
    drift = json.loads(drift_path.read_text(encoding="utf-8")) if drift_path.exists() else None
    performance_path = DATA / "gold" / "reports" / "realized_performance_latest.json"
    performance = json.loads(performance_path.read_text(encoding="utf-8")) if performance_path.exists() else None
    drift_features_path = DATA / "gold" / "reports" / "feature_drift_latest.csv"
    drift_features = (
        pd.read_csv(drift_features_path).fillna("").to_dict(orient="records")
        if drift_features_path.exists()
        else []
    )
    model_evaluations, registry_updated_at = load_model_evaluations()

    payload = {
        "as_of": str(predictions["as_of"].max()),
        "updated_at": pd.Timestamp.now().isoformat(timespec="seconds"),
        "data_mode": "snapshot",
        "tickers": universe.to_dict(orient="records"),
        "predictions": predictions.to_dict(orient="records"),
        "prediction_history": prediction_history,
        "prices": prices_export,
        "drift": drift,
        "performance": performance,
        "drift_features": drift_features,
        "model_evaluations": model_evaluations,
        "model_registry_updated_at": registry_updated_at,
    }
    target = PUBLIC / "market-snapshot.json"
    target.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Snapshot written: {target} ({target.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
