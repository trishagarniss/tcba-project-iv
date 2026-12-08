from __future__ import annotations

from io import BytesIO

import pandas as pd

from sectorstock.dashboard_data import dashboard_payload
from sectorstock.pipeline import read_silver
from sectorstock.storage import DataStore

PREDICTIONS_HISTORY = "stocks/predictions_history.csv"
PREDICTIONS_LATEST = "stocks/predictions_latest.csv"
DEFAULT_PAGE_SIZE = 100
MAX_PAGE_SIZE = 1000


def _positive_int(value: str | None, name: str, default: int) -> int:
    if value is None:
        return default
    try:
        parsed = int(value)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"Parameter '{name}' harus berupa bilangan bulat.") from exc
    if parsed < 1:
        raise ValueError(f"Parameter '{name}' minimal 1.")
    return parsed


def _date_filter(frame: pd.DataFrame, column: str, start: str | None, end: str | None) -> pd.DataFrame:
    dates = pd.to_datetime(frame[column], errors="coerce").dt.normalize()
    if start:
        start_date = pd.to_datetime(start, errors="coerce")
        if pd.isna(start_date):
            raise ValueError("Parameter 'from' harus tanggal yang valid, misalnya 2026-01-01.")
        frame = frame.loc[dates >= start_date.normalize()].copy()
        dates = dates.loc[frame.index]
    if end:
        end_date = pd.to_datetime(end, errors="coerce")
        if pd.isna(end_date):
            raise ValueError("Parameter 'to' harus tanggal yang valid, misalnya 2026-03-31.")
        frame = frame.loc[dates <= end_date.normalize()].copy()
    if start and end and pd.to_datetime(start) > pd.to_datetime(end):
        raise ValueError("Tanggal 'from' tidak boleh setelah tanggal 'to'.")
    return frame


def _records(frame: pd.DataFrame) -> list[dict]:
    """Convert pandas values to JSON-safe records, representing NaN as null."""
    import json

    return json.loads(frame.to_json(orient="records", date_format="iso"))


def get_consumer_data(params) -> dict:
    """Return the full dashboard overview or filtered Silver/Gold data pages."""
    dataset = (params.get("dataset") or "prices").strip().lower()
    if dataset == "overview":
        return dashboard_payload()
    if dataset not in {"prices", "predictions"}:
        raise ValueError("Parameter 'dataset' harus 'overview', 'prices', atau 'predictions'.")

    page = _positive_int(params.get("page"), "page", 1)
    page_size = _positive_int(params.get("page_size"), "page_size", DEFAULT_PAGE_SIZE)
    if page_size > MAX_PAGE_SIZE:
        raise ValueError(f"Parameter 'page_size' maksimal {MAX_PAGE_SIZE}.")

    ticker = (params.get("ticker") or "").strip().upper()
    start, end = params.get("from"), params.get("to")

    if dataset == "prices":
        frame = read_silver()
        date_column = "trade_date"
        frame[date_column] = pd.to_datetime(frame[date_column], errors="coerce")
        frame = frame.dropna(subset=[date_column])
        frame = _date_filter(frame, date_column, start, end)
        if ticker:
            frame = frame.loc[frame.ticker.astype("string").str.upper().eq(ticker)].copy()
        frame = frame.sort_values(["trade_date", "ticker"], kind="stable")
        frame[date_column] = frame[date_column].dt.strftime("%Y-%m-%d")
    else:
        store = DataStore()
        name = PREDICTIONS_HISTORY if PREDICTIONS_HISTORY in store.list("gold", PREDICTIONS_HISTORY) else PREDICTIONS_LATEST
        if name not in store.list("gold", name):
            raise ValueError("Data prediksi belum tersedia di Gold.")
        frame = pd.read_csv(BytesIO(store.read("gold", name)))
        if "as_of" not in frame:
            raise ValueError("Kolom tanggal prediksi 'as_of' tidak tersedia.")
        date_column = "as_of"
        frame[date_column] = pd.to_datetime(frame[date_column], errors="coerce")
        frame = frame.dropna(subset=[date_column])
        frame = _date_filter(frame, date_column, start, end)
        if ticker:
            frame = frame.loc[frame.ticker.astype("string").str.upper().eq(ticker)].copy()
        sort_columns = [column for column in ("as_of", "ticker", "horizon_trading_days") if column in frame]
        frame = frame.sort_values(sort_columns, kind="stable")
        frame[date_column] = frame[date_column].dt.strftime("%Y-%m-%d")

    total = len(frame)
    total_pages = (total + page_size - 1) // page_size
    start_index = (page - 1) * page_size
    records = _records(frame.iloc[start_index:start_index + page_size])
    return {
        "dataset": dataset,
        "filters": {"ticker": ticker or None, "from": start or None, "to": end or None},
        "page": page,
        "page_size": page_size,
        "total_rows": total,
        "total_pages": total_pages,
        "has_next": page < total_pages,
        "next_page": page + 1 if page < total_pages else None,
        "data": records,
    }
