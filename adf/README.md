# ADF daily stock pipeline

## Azure checkpoint (2026-12-04)

- Data Factory: `adf-tcba-idxsector`, resource group `rg-tcba-idxsector`, Indonesia Central.
- Azure Function linked service: `ls_tcba_function`; it stores the dedicated `adf-pipeline` Function Key as an encrypted credential in ADF. No key is stored in this repository.
- Pipeline: `pl_stock_daily`, with sequential POST activities for `ingest-daily`, `transform`, `features`, `retrain`, and `score`. Concurrency is limited to one run; activities have three retries and a 60-second retry interval.
- Schedule trigger: `trg_stock_daily_2300`, daily at 23:00 WIB (`SE Asia Standard Time`). It is currently **Stopped** until the local two-trading-session retrain gate is deployed and the pipeline is debugged.

## Retrain gate

`sectorstock/model.py` now waits for at least two new distinct Silver trading dates since the prior successful model training before retraining. If fewer dates are available, the response reports `skipped_no_new_date` or `skipped_waiting_for_two_new_sessions`; the existing model remains available for scoring. This change is local until it is pushed to `main` and the Function App deployment completes.

## Before starting the schedule

1. Push the pending `sectorstock/model.py` change to `main`; verify the Function App deployment succeeds.
2. In ADF Studio, Debug `pl_stock_daily` and check activity order, retry policy, latest `as_of`, and any non-empty `IngestDaily.errors`.
3. Fix partial-ingest validation if errors are reported as HTTP success.
4. Start `trg_stock_daily_2300` only after the debug run succeeds.

The daily pipeline does not run the 10-year backfill. The dashboard/Static Web App is outside this ADF scope.
