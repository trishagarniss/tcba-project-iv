from __future__ import annotations

import os
from functools import lru_cache

import jwt
from jwt import PyJWKClient


class EntraConfigurationError(RuntimeError):
    pass


def _settings() -> tuple[str, str, str, str]:
    tenant_id = os.getenv("ENTRA_TENANT_ID", "").strip()
    audience = os.getenv("ENTRA_API_AUDIENCE", "").strip()
    role = os.getenv("ENTRA_REQUIRED_ROLE", "Stocks.Read.All").strip()
    if not tenant_id or not audience:
        raise EntraConfigurationError(
            "ENTRA_TENANT_ID and ENTRA_API_AUDIENCE must be configured."
        )
    issuer = f"https://login.microsoftonline.com/{tenant_id}/v2.0"
    jwks_uri = f"https://login.microsoftonline.com/{tenant_id}/discovery/v2.0/keys"
    return issuer, audience, role, jwks_uri


@lru_cache(maxsize=4)
def _jwks_client(jwks_uri: str) -> PyJWKClient:
    return PyJWKClient(jwks_uri, cache_keys=True)


def validate_consumer_token(authorization: str | None) -> tuple[dict, int] | None:
    """Return an API error and status, or None when the Entra token is authorized."""
    if authorization and authorization.lower().startswith("bearer "):
        candidate = authorization.split(None, 1)[1].strip()
        if candidate.startswith("lsh_"):
            from sectorstock.consumer_registry import validate_api_key

            try:
                return validate_api_key(authorization)
            except Exception:
                return {"error": "Validasi token sementara tidak tersedia."}, 503

    if not authorization or not authorization.lower().startswith("bearer "):
        return {"error": "A Bearer access token is required."}, 401

    try:
        issuer, audience, required_role, jwks_uri = _settings()
        token = authorization.split(None, 1)[1].strip()
        if not token:
            return {"error": "A Bearer access token is required."}, 401
        signing_key = _jwks_client(jwks_uri).get_signing_key_from_jwt(token)
        claims = jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256"],
            audience=audience,
            issuer=issuer,
            options={"require": ["exp", "iss", "aud"]},
        )
    except EntraConfigurationError:
        return {"error": "Consumer API authentication is not configured."}, 503
    except (jwt.InvalidTokenError, jwt.PyJWKClientError, IndexError, ValueError):
        return {"error": "The access token is invalid or expired."}, 401
    except Exception:
        # Fail closed if Entra's signing keys cannot be reached or validated.
        return {"error": "Token validation is temporarily unavailable."}, 503

    roles = claims.get("roles", [])
    if not isinstance(roles, list) or required_role not in roles:
        return {"error": "The token does not include the required API role."}, 403
    return None
