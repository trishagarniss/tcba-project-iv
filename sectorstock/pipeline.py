from __future__ import annotations

from io import BytesIO

import pandas as pd

from sectorstock.config import data_root
from sectorstock.features import DEFAULT_HORIZONS, FEATURE_COLUMNS, build_features
from sectorstock.market_data import OUTPUT_COLUMNS, fetch_universe
from sectorstock.storage import DataStore
from sectorstock.universe import load_universe

SILVER_FILE = "stocks/ohlcv.parquet"


def _save_csv(store: DataStore, frame: pd.DataFrame, name: str) -> None:
    store.write("bronze", name, frame[OUTPUT_COLUMNS].to_csv(index=False, date_format="%Y-%m-%d").encode(), "text/csv")


def _sector_slug(sector: str) -> str:
    return sector.lower().replace("-", "_").replace(" ", "_")


def ingest_history(period: str = "10y", start: str | None = None, end: str | None = None) -> dict:
    """Fetch each symbol separately so failed symbols can be retried independently."""
    store, universe = DataStore(), load_universe()
    sector_by_ticker = universe.set_index("ticker")["sector"].to_dict()
    frames, errors = fetch_universe(universe.ticker.tolist(), period=period, start=start, end=end)
    files = rows = 0
    export_frames = []
    for ticker, frame in frames.items():
        if frame.empty:
            continue
        sector_path = _sector_slug(sector_by_ticker[ticker])
        _save_csv(store, frame, f"history/sector={sector_path}/ticker={ticker}/history.csv")
        export_frames.append(frame)
        files += 1
        rows += len(frame)
    if export_frames:
        local_path = data_root() / "exports" / "indonesia_multisector_daily_10y.csv"
        local_path.parent.mkdir(parents=True, exist_ok=True)
        pd.concat(export_frames, ignore_index=True).sort_values(["ticker", "trade_date"]).to_csv(local_path, index=False, date_format="%Y-%m-%d")
    return {"tickers_requested": len(universe), "ticker_files_saved": files, "rows_saved": rows, "combined_csv": "data/exports/indonesia_multisector_daily_10y.csv", "errors": errors}


def ingest_recent() -> dict:
    store, universe = DataStore(), load_universe()
    sector_by_ticker = universe.set_index("ticker")["sector"].to_dict()
    frames, errors = fetch_universe(universe.ticker.tolist(), period="1mo")
    files = rows = 0
    for ticker, frame in frames.items():
        if frame.empty:
            continue
        for day, daily in frame.groupby(pd.to_datetime(frame.trade_date).dt.strftime("%Y-%m-%d")):
            sector_path = _sector_slug(sector_by_ticker[ticker])
            _save_csv(store, daily, f"daily/sector={sector_path}/date={day}/ticker={ticker}.csv")
            files += 1
            rows += len(daily)
    return {"tickers_requested": len(universe), "files_saved": files, "rows_saved": rows, "errors": errors}


def _clean(frame: pd.DataFrame) -> pd.DataFrame:
    frame = frame.copy()
    frame.columns = [str(c).strip().lower() for c in frame.columns]
    frame["ticker"] = frame.ticker.astype("string").str.upper().str.strip()
    frame["trade_date"] = pd.to_datetime(frame.trade_date, errors="coerce").dt.tz_localize(None).dt.normalize()
    numeric = ["open", "high", "low", "close", "adj_close", "volume"]
    for col in numeric:
        frame[col] = pd.to_numeric(frame[col], errors="coerce")
    # Do not interpolate financial prices: holidays and non-trading days are not missing rows.
    frame = frame.dropna(subset=["ticker", "trade_date", "open", "high", "low", "close", "adj_close", "volume"])
    frame = frame[
        frame.ticker.ne("") & frame.open.gt(0) & frame.high.gt(0) & frame.low.gt(0)
        & frame.close.gt(0) & frame.adj_close.gt(0) & frame.volume.ge(0)
        & frame.high.ge(frame[["open", "low", "close"]].max(axis=1))
        & frame.low.le(frame[["open", "high", "close"]].min(axis=1))
    ]
    return frame.sort_values(["ticker", "trade_date"]).drop_duplicates(["ticker", "trade_date"], keep="last")


def transform() -> dict:
    store = DataStore()
    names = [n for n in store.list("bronze", "history/") + store.list("bronze", "daily/") if n.endswith(".csv")]
    if not names:
        raise ValueError("Bronze CSV tidak ditemukan; jalankan ingest-history terlebih dahulu.")
    pieces = [pd.read_csv(BytesIO(store.read("bronze", name))) for name in names]
    raw = _clean(pd.concat(pieces, ignore_index=True))
    master = load_universe()[["ticker", "company", "sector_code", "sector"]]
    silver = raw.merge(master, on="ticker", how="inner", validate="many_to_one")
    if silver.empty:
        raise ValueError("Tidak ada ticker Bronze yang cocok dengan ticker master.")
    # Stable schema; feature and future-label generation happens from this Silver layer.
    silver = silver.sort_values(["ticker", "trade_date"]).reset_index(drop=True)
    store.write_parquet("silver", SILVER_FILE, silver)
    coverage = silver.groupby(["sector", "ticker"], as_index=False).agg(
        rows=("trade_date", "size"), first_date=("trade_date", "min"), last_date=("trade_date", "max")
    )
    store.write("silver", "reports/coverage.csv", coverage.to_csv(index=False, date_format="%Y-%m-%d").encode(), "text/csv")
    return {"bronze_files": len(names), "silver_rows": len(silver), "tickers": int(silver.ticker.nunique()),
            "sectors": sorted(silver.sector.unique().tolist()), "first_date": silver.trade_date.min().date().isoformat(),
            "last_date": silver.trade_date.max().date().isoformat(), "cleaning": "invalid/null OHLCV removed; duplicate ticker-date kept last; no interpolation"}


def read_silver() -> pd.DataFrame:
    return DataStore().read_parquet("silver", SILVER_FILE)


def make_feature_export() -> dict:
    frame = build_features(read_silver())
    DataStore().write_parquet("silver", "stocks/features_and_labels.parquet", frame)
    targets = [column for horizon in DEFAULT_HORIZONS for column in (f"future_return_{horizon}d", f"future_up_{horizon}d")]
    return {"rows": len(frame), "features": FEATURE_COLUMNS, "targets": targets}
