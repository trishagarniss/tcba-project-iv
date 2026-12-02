# Indonesia Multi-Sector Stock Forecasting

Azure-ready medallion pipeline for daily Indonesian equity OHLCV data across five sectors. This repository has not been connected to GitHub or deployed to Azure.

## Universe and data format

The ticker master is `configs/stock_universe.csv` (50 tickers across Financials, Healthcare, Consumer Non-Cyclicals, Properties and Real Estate, and Consumer Cyclicals). Yahoo symbols use the `.JK` suffix. The selected interval is one trading-day bar (`1d`) over up to ten years; some newer listings naturally have shorter history.

Keep **one raw CSV per ticker** in Bronze. Its tidy partition-style path is `bronze/history/sector=financials/ticker=BBNI.JK/history.csv`; the same pattern is used for the other sectors. That makes missing/failed symbols easy to identify and rerun. The initial pull also writes one convenience file, `data/exports/indonesia_multisector_daily_10y.csv`. Sector labels are added from the ticker master during transform. Silver is one consolidated Parquet table with `ticker`, `company`, `sector_code`, and `sector`.

Raw CSV fields: `ticker`, `trade_date`, `open`, `high`, `low`, `close`, `adj_close`, and `volume`. We omit dividend and split event columns because the model does not use them as features. `adj_close` already reflects corporate-action adjustments; for gap/range features, OHLC values are scaled by the `adj_close / close` factor so split/dividend jumps do not appear as ordinary price movement.

## Local start

Use Python 3.11 or newer. In PowerShell from the repository folder:

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m sectorstock.cli check-universe --period 10y
```

Review `data/reports/universe_coverage.csv` before provisioning cloud resources. The backfill is sequential and pauses between ticker requests; it stops after rate limiting and does not retry around provider limits.

```powershell
python -m sectorstock.cli ingest-history --period 10y
python -m sectorstock.cli transform
python -m sectorstock.cli features
python -m sectorstock.cli retrain --force
python -m sectorstock.cli score
```

## Cleaning and modeling

Transform parses dates and numeric columns, removes rows with missing/invalid OHLCV or impossible high/low relationships, drops duplicate `(ticker, trade_date)` rows, and maps sector/company metadata. It does **not** interpolate prices: exchange holidays and non-trading days are not missing observations. Silver stays a factual price table; engineered fields and labels are saved separately.

Predictors use only current/past data: 1/5/20-session returns, overnight gap, daily range, 5/20-session volatility, and 20-session relative volume. For each sector, two horizons (5 and 7 trading sessions) and two models are fit: Linear Regression estimates forward adjusted-close return; Logistic Regression estimates whether that return is positive. This gives up to 20 model artifacts per version (5 sectors × 2 horizons × 2 model types). Compare them using a chronological holdout, with a purged gap before the test period. Price movement is uncertain; model outputs are research results, not investment advice.

At daily scoring time, latest rows generate forecast return and probability of an up move for the 5- and 7-session horizons. Retraining skips if the Silver data has no new latest date; on a new date it writes a new version and evaluation metrics. Two separate retrains require at least two later observations ingested on separate runs/dates.

## Azure Functions and orchestration

Local folders are used unless `AZURE_STORAGE_CONNECTION_STRING` or `AZURE_STORAGE_ACCOUNT_URL` is set. In Azure, configure private Blob containers `bronze`, `silver`, and `gold`; use the Function App managed identity for data access. Keep connection strings and Function keys out of Git.

Routes:

- `GET /api/health`
- `POST /api/ingest-daily`
- `POST /api/transform`
- `POST /api/features`
- `POST /api/retrain`
- `POST /api/score`

Planned daily ADF sequence: ingest daily → transform → features → retrain → score. Configure one schedule in ADF; do not also enable a Function Timer for the same flow. Initial 10-year backfill runs once from a controlled local command or one-time backfill job, not every day. ADF/Function resources are not provisioned by this repository.

## Suggested Azure names

Names are proposals; add a short unique suffix where Azure requires global uniqueness.

| Resource | Suggested name |
|---|---|
| Resource group | `rg-idxsector-dev` |
| ADLS Gen2 data lake | `stidxsector<unique>` |
| Function host storage | `stidxfunc<unique>` |
| Function App | `func-idxsector-dev-<unique>` |
| Data Factory | `adf-idxsector-dev-<unique>` |
| ADF daily pipeline | `pl-market-daily` |
| ADF backfill pipeline | `pl-market-backfill-once` |
| Static Web App dashboard | `swa-idxsector-dev-<unique>` |

Set a cost budget alert before creating compute resources. Alerts notify; they do not automatically stop spend. The exact monthly bill depends on region, runs, storage, and the student subscription's current credits.

## GitHub

GitHub is for source history, review, CI, and later deployment. The workflow checks Python compilation. The project does not push itself, ingest data in GitHub Actions, or create Azure resources. `data/`, local settings, `.env`, model artifacts, and virtual environments are ignored.

## Data provider note

`yfinance` is an independent research/education library and Yahoo's data terms govern permitted use. Check the current terms and the lecturer's approved usage before enabling automated daily requests in Azure. See [yfinance documentation](https://ranaroussi.github.io/yfinance/).
