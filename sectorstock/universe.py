from __future__ import annotations

import pandas as pd

from sectorstock.config import tickers_file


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
    return frame.reset_index(drop=True)
