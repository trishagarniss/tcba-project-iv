from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parents[1]
load_dotenv(PROJECT_ROOT / ".env", override=False)


def setting(name: str, default: str | None = None) -> str | None:
    value = os.getenv(name, default)
    return value.strip() if isinstance(value, str) else value


def int_setting(name: str, default: int) -> int:
    value = setting(name)
    return int(value) if value else default


def float_setting(name: str, default: float) -> float:
    value = setting(name)
    return float(value) if value else default


def data_root() -> Path:
    configured = setting("DATA_ROOT", "data") or "data"
    root = Path(configured)
    return root if root.is_absolute() else PROJECT_ROOT / root


def tickers_file() -> Path:
    return PROJECT_ROOT / "configs" / "stock_universe.csv"
