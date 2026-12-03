from __future__ import annotations

import argparse
import json

from sectorstock.config import data_root
from sectorstock.drift import detect_feature_drift, evaluate_realized_performance
from sectorstock.market_data import coverage_report, fetch_universe
from sectorstock.model import score_latest, train_models
from sectorstock.pipeline import ingest_history, ingest_recent, make_feature_export, transform
from sectorstock.universe import load_universe


def main() -> int:
    parser = argparse.ArgumentParser(description="Multi-sector Indonesian stocks pipeline")
    commands = parser.add_subparsers(dest="command", required=True)
    check = commands.add_parser("check-universe", help="Fetch data coverage per ticker")
    check.add_argument("--period", default="10y")
    history = commands.add_parser("ingest-history", help="Initial historical backfill")
    history.add_argument("--period", default="10y")
    history.add_argument("--start")
    history.add_argument("--end")
    commands.add_parser("ingest-daily", help="Fetch recent daily data")
    commands.add_parser("transform", help="Clean Bronze CSV to Silver Parquet")
    commands.add_parser("features", help="Build lagged features and 3/5/7 trading-day labels")
    train = commands.add_parser("retrain", help="Train sector and horizon models")
    train.add_argument("--force", action="store_true")
    commands.add_parser("score", help="Write latest predictions to Gold")
    commands.add_parser("check-drift", help="Compare recent features with the prior 252 market sessions")
    commands.add_parser("check-performance", help="Evaluate archived forecasts against realized returns")
    args = parser.parse_args()
    if args.command == "check-universe":
        universe = load_universe()
        frames, errors = fetch_universe(universe.ticker.tolist(), period=args.period)
        report = coverage_report(frames, errors).merge(universe[["ticker", "sector"]], on="ticker", how="left")
        out = data_root() / "reports" / "universe_coverage.csv"
        out.parent.mkdir(parents=True, exist_ok=True)
        report.to_csv(out, index=False)
        print(report.to_string(index=False))
        print(f"\nTotal rows: {int(report.rows.sum())}; report: {out}")
        return 2 if report.status.astype(str).str.contains("rate limit|too many|429", case=False).any() else 0
    operations = {
        "ingest-history": lambda: ingest_history(args.period, args.start, args.end),
        "ingest-daily": ingest_recent,
        "transform": transform,
        "features": make_feature_export,
        "retrain": lambda: train_models(force=args.force),
        "score": score_latest,
        "check-drift": detect_feature_drift,
        "check-performance": evaluate_realized_performance,
    }
    print(json.dumps(operations[args.command](), indent=2, ensure_ascii=False, default=str))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
