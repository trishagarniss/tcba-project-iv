from __future__ import annotations

import json
import logging

import azure.functions as func

from sectorstock.model import score_latest, train_models
from sectorstock.drift import detect_feature_drift, evaluate_realized_performance
from sectorstock.dashboard_data import dashboard_payload
from sectorstock.pipeline import ingest_recent, transform
from sectorstock.consumer_api import get_consumer_data
from sectorstock.entra_auth import validate_consumer_token
from sectorstock.consumer_registry import ConsumerActionError, consumer_action

app = func.FunctionApp()


def _json(body: dict, status: int = 200) -> func.HttpResponse:
    return func.HttpResponse(
        json.dumps(body, ensure_ascii=False, default=str),
        status_code=status,
        mimetype="application/json",
    )


def _run(operation):
    try:
        return _json(operation())
    except ValueError as exc:
        return _json({"error": str(exc)}, 400)
    except Exception as exc:
        logging.exception("Function operation failed")
        return _json({"error": "Operation failed; see Function App logs"}, 500)


@app.route(route="health", methods=["GET"], auth_level=func.AuthLevel.ANONYMOUS)
def health(req: func.HttpRequest) -> func.HttpResponse:
    return _json({"status": "ok", "service": "indonesia-multisector-stocks"})


@app.route(route="dashboard-data", methods=["GET"], auth_level=func.AuthLevel.FUNCTION)
def dashboard_data(req: func.HttpRequest) -> func.HttpResponse:
    """Read-only JSON endpoint for the dashboard's current Silver/Gold data."""
    return _run(dashboard_payload)


@app.route(route="consumer-data", methods=["GET"], auth_level=func.AuthLevel.ANONYMOUS)
def consumer_data(req: func.HttpRequest) -> func.HttpResponse:
    """Market data protected by an email-verified API token or Entra access token."""
    auth_error = validate_consumer_token(req.headers.get("Authorization"))
    if auth_error:
        return _json(auth_error[0], auth_error[1])
    return _run(lambda: get_consumer_data(req.params))


@app.route(route="consumer/{action}", methods=["POST"], auth_level=func.AuthLevel.FUNCTION)
def consumer_gateway(req: func.HttpRequest) -> func.HttpResponse:
    """Registration, email verification, token issuance, and admin revocation."""
    action = req.route_params.get("action", "")
    try:
        body = req.get_json()
    except ValueError:
        body = {}
    if not isinstance(body, dict):
        return _json({"error": "Body harus berupa objek JSON."}, 400)
    try:
        return _json(consumer_action(action, body))
    except ConsumerActionError as exc:
        return _json({"error": str(exc)}, exc.status_code)
    except ValueError as exc:
        return _json({"error": str(exc)}, 400)
    except Exception:
        logging.exception("Consumer gateway operation failed")
        return _json({"error": "Permintaan gagal diproses; periksa log Function App."}, 500)


@app.route(route="ingest-daily", methods=["POST"], auth_level=func.AuthLevel.FUNCTION)
def ingest_daily(req: func.HttpRequest) -> func.HttpResponse:
    return _run(ingest_recent)


@app.route(route="transform", methods=["POST"], auth_level=func.AuthLevel.FUNCTION)
def transform_http(req: func.HttpRequest) -> func.HttpResponse:
    return _run(transform)


@app.route(route="retrain", methods=["POST"], auth_level=func.AuthLevel.FUNCTION)
def retrain_http(req: func.HttpRequest) -> func.HttpResponse:
    try:
        body = req.get_json()
    except ValueError:
        body = {}
    force = bool(body.get("force", False)) if isinstance(body, dict) else False
    return _run(lambda: train_models(force=force))


@app.route(route="score", methods=["POST"], auth_level=func.AuthLevel.FUNCTION)
def score_http(req: func.HttpRequest) -> func.HttpResponse:
    return _run(score_latest)


@app.route(route="check-drift", methods=["POST"], auth_level=func.AuthLevel.FUNCTION)
def check_drift_http(req: func.HttpRequest) -> func.HttpResponse:
    return _run(detect_feature_drift)


@app.route(route="check-performance", methods=["POST"], auth_level=func.AuthLevel.FUNCTION)
def check_performance_http(req: func.HttpRequest) -> func.HttpResponse:
    return _run(evaluate_realized_performance)


@app.route(route="features", methods=["POST"], auth_level=func.AuthLevel.FUNCTION)
def features_http(req: func.HttpRequest) -> func.HttpResponse:
    from sectorstock.pipeline import make_feature_export
    return _run(make_feature_export)
