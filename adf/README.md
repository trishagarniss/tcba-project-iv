# Data Factory pipeline outline

Create one daily schedule trigger and call the Function endpoints in sequence:

1. `POST /api/ingest-daily`
2. `POST /api/transform`
3. `POST /api/features`
4. `POST /api/retrain`
5. `POST /api/score`

Set the schedule after the IDX daily bar is available (after market close). Include a retry policy for transient Function failures and avoid overlapping runs. ADF is the only scheduler; do not also enable a Function Timer for this same flow.

Historical backfill is a separate one-time pipeline/run, covering every ticker in `configs/stock_universe.csv` (currently 50 individual ticker files); do not invoke it from the daily trigger. Function keys belong in Key Vault/secure linked configuration, not committed files. Mark Web Activity request headers and outputs secure.

This directory is a design note only. No Azure Data Factory resource or pipeline has been created yet.
