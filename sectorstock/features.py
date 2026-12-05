from __future__ import annotations

import numpy as np
import pandas as pd

FEATURE_COLUMNS = [
    "return_1d", "return_5d", "return_20d", "gap_pct", "range_pct",
    "volatility_5d", "volatility_20d", "volume_ratio_20d",
]
DEFAULT_HORIZONS = tuple(range(1, 21))


def build_features(ohlcv: pd.DataFrame, *, horizons: tuple[int, ...] = DEFAULT_HORIZONS) -> pd.DataFrame:
    """Build lagged-only predictors and forward return/direction labels per ticker."""
    frame = ohlcv.copy().sort_values(["ticker", "trade_date"]).reset_index(drop=True)
    grouped = frame.groupby("ticker", sort=False)
    prev_adj = grouped["adj_close"].shift(1)
    adjustment = frame["adj_close"] / frame["close"].replace(0, np.nan)
    adjusted_open = frame["open"] * adjustment
    adjusted_high = frame["high"] * adjustment
    adjusted_low = frame["low"] * adjustment
    frame["return_1d"] = frame["adj_close"] / prev_adj - 1
    frame["return_5d"] = frame["adj_close"] / grouped["adj_close"].shift(5) - 1
    frame["return_20d"] = frame["adj_close"] / grouped["adj_close"].shift(20) - 1
    frame["gap_pct"] = adjusted_open / prev_adj - 1
    frame["range_pct"] = (adjusted_high - adjusted_low) / frame["adj_close"].replace(0, np.nan)
    frame["volatility_5d"] = grouped["return_1d"].transform(lambda s: s.rolling(5, min_periods=5).std())
    frame["volatility_20d"] = grouped["return_1d"].transform(lambda s: s.rolling(20, min_periods=15).std())
    avg_volume = grouped["volume"].transform(lambda s: s.rolling(20, min_periods=15).mean())
    frame["volume_ratio_20d"] = frame["volume"] / avg_volume.replace(0, np.nan)
    frame[FEATURE_COLUMNS] = frame[FEATURE_COLUMNS].replace([np.inf, -np.inf], np.nan)
    for horizon in horizons:
        future = grouped["adj_close"].shift(-horizon)
        frame[f"future_return_{horizon}d"] = future / frame["adj_close"] - 1
        frame[f"future_up_{horizon}d"] = np.where(
            future.notna(), (frame[f"future_return_{horizon}d"] > 0).astype(float), np.nan
        )
    return frame
