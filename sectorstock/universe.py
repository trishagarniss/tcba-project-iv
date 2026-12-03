from __future__ import annotations

import pandas as pd

from sectorstock.config import tickers_file

EXPECTED_TICKER_COUNT = 50


def load_universe(path=None) -> pd.DataFrame:
    frame = pd.read_csv(path or tickers_file(), dtype={"ticker": str})
    required = {"ticker", "company", "sector_code", "sector"}
    missing = required.difference(frame.columns)
    if missing:
        raise ValueError(f"Universe file is missing columns: {sorted(missing)}")
    frame["ticker"] = frame["ticker"].str.strip().str.upper()
    frame = frame[frame["ticker"].ne("")].drop_duplicates("ticker")
    if frame.empty:
        raise ValueError("The ticker universe is empty")
    if len(frame) != EXPECTED_TICKER_COUNT:
        raise ValueError(
            f"Expected {EXPECTED_TICKER_COUNT} unique tickers, found {len(frame)} in {path or tickers_file()}"
        )
    return frame.reset_index(drop=True)
