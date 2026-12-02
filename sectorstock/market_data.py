from __future__ import annotations

import time
import pandas as pd
import yfinance as yf

from sectorstock.config import float_setting

OUTPUT_COLUMNS = [
    "ticker", "trade_date", "open", "high", "low", "close",
    "adj_close", "volume",
]


def fetch_ticker_history(
    ticker: str,
    *,
    period: str = "max",
    start: str | None = None,
    end: str | None = None,
) -> pd.DataFrame:
    # Adjusted Close supports return targets; action-event columns are not needed.
    kwargs = {"interval": "1d", "auto_adjust": False, "actions": False}
    if start:
        kwargs["start"] = start
        if end:
            kwargs["end"] = end
    else:
        kwargs["period"] = period
    source = yf.Ticker(ticker).history(**kwargs)
    if source is None or source.empty:
        return pd.DataFrame(columns=OUTPUT_COLUMNS)

    source = source.reset_index()
    date_col = next((c for c in source.columns if str(c).lower() in {"date", "datetime"}), None)
    if date_col is None:
        raise ValueError(f"No date column returned for {ticker}")

    def find_column(*names):
        return next((c for c in source.columns if str(c).lower() in names), None)

    close_col = find_column("close")
    if close_col is None:
        raise ValueError(f"No Close column returned for {ticker}")
    adj_col = find_column("adj close", "adj_close")
    volume_col = find_column("volume")
    trade_dates = pd.to_datetime(source[date_col])
    # Preserve the exchange-local calendar date; converting a midnight Jakarta
    # timestamp to UTC would otherwise move it to the previous date.
    if getattr(trade_dates.dt, "tz", None) is not None:
        trade_dates = trade_dates.dt.tz_localize(None)
    result = pd.DataFrame({
        "ticker": ticker,
        "trade_date": trade_dates.dt.normalize(),
        "open": source[find_column("open")],
        "high": source[find_column("high")],
        "low": source[find_column("low")],
        "close": source[close_col],
        "adj_close": source[adj_col] if adj_col else source[close_col],
        "volume": source[volume_col],
    })
    return result[OUTPUT_COLUMNS].dropna(subset=["trade_date", "close"]).reset_index(drop=True)


def fetch_universe(
    tickers: list[str],
    *,
    period: str = "max",
    start: str | None = None,
    end: str | None = None,
) -> tuple[dict[str, pd.DataFrame], list[dict[str, str]]]:
    """Fetch symbols sequentially; stop on provider throttling and do not retry."""
    pause = max(0.0, float_setting("REQUEST_PAUSE_SECONDS", 1.0))
    frames: dict[str, pd.DataFrame] = {}
    errors: list[dict[str, str]] = []
    rate_limited = False
    for index, ticker in enumerate(tickers):
        if rate_limited:
            errors.append({"ticker": ticker, "error": "not checked after provider rate limit"})
            continue
        try:
            frame = fetch_ticker_history(ticker, period=period, start=start, end=end)
            frames[ticker] = frame
            if frame.empty:
                errors.append({"ticker": ticker, "error": "no rows returned"})
        except Exception as exc:  # Preserve per-symbol failure details in the report.
            message = str(exc)
            errors.append({"ticker": ticker, "error": message[:500]})
            if any(token in message.lower() for token in ("rate limit", "too many", "429")):
                rate_limited = True
        if index < len(tickers) - 1 and pause:
            time.sleep(pause)
    return frames, errors


def coverage_report(frames: dict[str, pd.DataFrame], errors: list[dict[str, str]]) -> pd.DataFrame:
    error_map = {item["ticker"]: item["error"] for item in errors}
    rows = []
    for ticker, frame in frames.items():
        if frame.empty:
            first = last = ""
        else:
            first = pd.to_datetime(frame["trade_date"]).min().date().isoformat()
            last = pd.to_datetime(frame["trade_date"]).max().date().isoformat()
        rows.append({
            "ticker": ticker,
            "rows": int(len(frame)),
            "first_date": first,
            "last_date": last,
            "status": "ok" if len(frame) else error_map.get(ticker, "no data"),
        })
    for item in errors:
        if item["ticker"] not in frames:
            rows.append({"ticker": item["ticker"], "rows": 0, "first_date": "", "last_date": "", "status": item["error"]})
    return pd.DataFrame(rows).sort_values("ticker").reset_index(drop=True)
