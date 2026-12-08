from __future__ import annotations

import hashlib
import json
import re
import secrets
from datetime import datetime, timedelta, timezone
from urllib.parse import quote

from sectorstock.config import setting
from sectorstock.storage import DataStore

TOKEN_HOURS = 12
VERIFY_MINUTES = 20
RESEND_COOLDOWN_SECONDS = 60
MAX_EMAILS_PER_DAY = 5
API_REQUESTS_PER_MINUTE = 60
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


class ConsumerActionError(RuntimeError):
    def __init__(self, message: str, status_code: int):
        super().__init__(message)
        self.status_code = status_code


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(value: datetime) -> str:
    return value.astimezone(timezone.utc).isoformat(timespec="seconds")


def _hash(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _email(value: object) -> str:
    address = value.strip().lower() if isinstance(value, str) else ""
    if len(address) > 254 or not EMAIL_RE.fullmatch(address):
        raise ValueError("Masukkan alamat email yang valid.")
    return address


def _path(kind: str, key: str) -> str:
    return f"api/{kind}/{key}.json"


def _read(path: str) -> tuple[dict | None, str | None]:
    store = DataStore()
    if store.is_azure:
        from azure.core import MatchConditions
        from azure.core.exceptions import ResourceNotFoundError

        blob = store.service.get_blob_client(store._container("gold"), path)
        try:
            properties = blob.get_blob_properties()
            payload = blob.download_blob(etag=properties.etag, match_condition=MatchConditions.IfNotModified).readall()
        except ResourceNotFoundError:
            return None, None
        return json.loads(payload.decode("utf-8")), str(properties.etag)

    local_path = store.root / "gold" / path
    if not local_path.is_file():
        return None, None
    return json.loads(local_path.read_text(encoding="utf-8")), "local"


def _write(path: str, value: dict, etag: str | None = None) -> bool:
    store = DataStore()
    payload = json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    if store.is_azure:
        from azure.core import MatchConditions
        from azure.core.exceptions import ResourceExistsError, ResourceModifiedError
        from azure.storage.blob import ContentSettings

        blob = store.service.get_blob_client(store._container("gold"), path)
        options = {
            "overwrite": etag is not None,
            "content_settings": ContentSettings(content_type="application/json"),
        }
        if etag is not None:
            options.update({"etag": etag, "match_condition": MatchConditions.IfNotModified})
        try:
            blob.upload_blob(payload, **options)
        except (ResourceExistsError, ResourceModifiedError):
            return False
        return True

    local_path = store.root / "gold" / path
    local_path.parent.mkdir(parents=True, exist_ok=True)
    if etag is None and local_path.exists():
        return False
    local_path.write_bytes(payload)
    return True


def _delete(path: str, etag: str | None = None) -> None:
    store = DataStore()
    if store.is_azure:
        from azure.core import MatchConditions
        from azure.core.exceptions import ResourceNotFoundError, ResourceModifiedError

        blob = store.service.get_blob_client(store._container("gold"), path)
        try:
            if etag is None:
                blob.delete_blob(delete_snapshots="include")
            else:
                blob.delete_blob(delete_snapshots="include", etag=etag, match_condition=MatchConditions.IfNotModified)
        except (ResourceNotFoundError, ResourceModifiedError):
            pass
        return

    local_path = store.root / "gold" / path
    if local_path.is_file():
        local_path.unlink()


def _send_verification_email(address: str, verification_token: str) -> None:
    connection_string = setting("ACS_EMAIL_CONNECTION_STRING")
    sender = setting("ACS_EMAIL_SENDER")
    public_url = (setting("PUBLIC_APP_URL") or "").rstrip("/")
    if not connection_string or not sender or not public_url:
        raise ConsumerActionError("Pengiriman email belum dikonfigurasi. Hubungi pengelola API.", 503)

    try:
        from azure.communication.email import EmailClient
    except ImportError as exc:
        raise ConsumerActionError("SDK ACS Email belum tersedia di Function App.", 503) from exc

    link = f"{public_url}/api-access/#verification={quote(verification_token, safe='')}"
    client = EmailClient.from_connection_string(connection_string)
    message = {
        "senderAddress": sender,
        "recipients": {"to": [{"address": address}]},
        "content": {
            "subject": "Verifikasi akses API LenSaham",
            "plainText": (
                "Buka tautan berikut untuk memverifikasi email dan menerbitkan token API "
                f"LenSaham yang berlaku 12 jam: {link}\n\n"
                f"Tautan berlaku {VERIFY_MINUTES} menit dan hanya dapat digunakan sekali."
            ),
            "html": (
                "<p>Verifikasi email untuk menerbitkan token API LenSaham yang berlaku 12 jam.</p>"
                f'<p><a href="{link}">Verifikasi dan tampilkan token</a></p>'
                f"<p>Tautan berlaku {VERIFY_MINUTES} menit dan hanya dapat digunakan sekali.</p>"
            ),
        },
    }
    try:
        result = client.begin_send(message).result()
    except Exception as exc:
        raise ConsumerActionError("ACS gagal menerima email verifikasi. Coba lagi nanti.", 503) from exc
    if result.get("status") != "Succeeded":
        raise ConsumerActionError("ACS tidak mengonfirmasi pengiriman email.", 503)


def _register(body: dict) -> dict:
    address = _email(body.get("email"))
    organization = body.get("organization")
    organization = organization.strip() if isinstance(organization, str) else ""
    if not 2 <= len(organization) <= 120:
        raise ValueError("Nama organisasi harus berisi 2–120 karakter.")

    now = _now()
    email_hash = _hash(address)
    member_path = _path("consumers", email_hash)
    member, etag = _read(member_path)
    if member and member.get("status") == "revoked":
        raise ConsumerActionError("Akses email ini dinonaktifkan. Hubungi pengelola API.", 403)
    if member and member.get("organization") != organization and member.get("verified"):
        raise ConsumerActionError("Email ini sudah terdaftar untuk organisasi lain.", 409)

    sent_at = member.get("verification_sent_at", []) if member else []
    recent = []
    for item in sent_at:
        try:
            timestamp = datetime.fromisoformat(item)
            if now - timestamp < timedelta(days=1):
                recent.append(item)
        except (TypeError, ValueError):
            continue
    if recent:
        last_sent = datetime.fromisoformat(recent[-1])
        if (now - last_sent).total_seconds() < RESEND_COOLDOWN_SECONDS:
            raise ConsumerActionError("Tunggu sebentar sebelum meminta tautan verifikasi baru.", 429)
    if len(recent) >= MAX_EMAILS_PER_DAY:
        raise ConsumerActionError("Batas pengiriman email verifikasi harian tercapai.", 429)

    raw_verification = secrets.token_urlsafe(32)
    verification_hash = _hash(raw_verification)
    verification_path = _path("verifications", verification_hash)
    verification_record = {
        "email_hash": email_hash,
        "expires_at": _iso(now + timedelta(minutes=VERIFY_MINUTES)),
    }
    if not _write(verification_path, verification_record):
        raise RuntimeError("Gagal membuat tautan verifikasi. Coba lagi.")

    updated_member = member or {
        "email": address,
        "organization": organization,
        "status": "pending",
        "verified": False,
        "created_at": _iso(now),
        "verification_sent_at": [],
        "current_token_hash": None,
    }
    updated_member["verification_sent_at"] = recent + [_iso(now)]
    updated_member["last_verification_expires_at"] = verification_record["expires_at"]
    if not _write(member_path, updated_member, etag):
        _delete(verification_path)
        raise ConsumerActionError("Permintaan baru saja diproses. Periksa email atau coba lagi sebentar.", 409)

    try:
        _send_verification_email(address, raw_verification)
    except Exception:
        # Never log the email token or ACS credentials.
        _delete(verification_path)
        raise
    return {"message": "Jika alamat dapat menerima email, tautan verifikasi akan segera dikirim."}


def _verify(body: dict) -> dict:
    raw_token = body.get("verification_token")
    if not isinstance(raw_token, str) or not 32 <= len(raw_token) <= 160:
        raise ValueError("Tautan verifikasi tidak valid atau sudah kedaluwarsa.")

    verification_path = _path("verifications", _hash(raw_token))
    verification, verification_etag = _read(verification_path)
    if not verification:
        raise ValueError("Tautan verifikasi tidak valid atau sudah digunakan.")
    try:
        expires_at = datetime.fromisoformat(verification["expires_at"])
    except (KeyError, TypeError, ValueError):
        _delete(verification_path, verification_etag)
        raise ValueError("Tautan verifikasi tidak valid atau sudah kedaluwarsa.")
    if expires_at <= _now():
        _delete(verification_path, verification_etag)
        raise ValueError("Tautan verifikasi sudah kedaluwarsa. Minta tautan baru.")

    member_path = _path("consumers", verification["email_hash"])
    member, member_etag = _read(member_path)
    if not member or member.get("status") == "revoked":
        _delete(verification_path, verification_etag)
        raise ValueError("Akses konsumen tidak tersedia.")
    if not _delete_once(verification_path, verification_etag):
        raise ValueError("Tautan verifikasi sudah digunakan.")

    now = _now()
    raw_access_token = f"lsh_{secrets.token_urlsafe(36)}"
    token_hash = _hash(raw_access_token)
    expires = now + timedelta(hours=TOKEN_HOURS)
    new_token = {
        "email_hash": verification["email_hash"],
        "expires_at": _iso(expires),
        "revoked": False,
        "scopes": ["overview", "prices", "predictions"],
    }
    if not _write(_path("tokens", token_hash), new_token):
        raise RuntimeError("Gagal menerbitkan token API. Minta tautan verifikasi baru.")

    old_hash = member.get("current_token_hash")
    if old_hash:
        _revoke_token(old_hash)
    member.update({
        "status": "active",
        "verified": True,
        "verified_at": _iso(now),
        "current_token_hash": token_hash,
        "token_expires_at": _iso(expires),
    })
    if not _write(member_path, member, member_etag):
        _revoke_token(token_hash)
        raise RuntimeError("Konsumen berubah saat token diterbitkan. Minta tautan baru.")
    return {
        "access_token": raw_access_token,
        "token_type": "Bearer",
        "expires_at": _iso(expires),
        "expires_in_seconds": TOKEN_HOURS * 60 * 60,
        "scopes": new_token["scopes"],
        "api_url": "https://func-tcba-idxsector-ctg8beftf8hgbqev.indonesiacentral-01.azurewebsites.net/api/consumer-data?dataset=overview",
    }


def _delete_once(path: str, etag: str | None) -> bool:
    if etag is None:
        return False
    store = DataStore()
    if store.is_azure:
        from azure.core import MatchConditions
        from azure.core.exceptions import ResourceNotFoundError, ResourceModifiedError

        blob = store.service.get_blob_client(store._container("gold"), path)
        try:
            blob.delete_blob(delete_snapshots="include", etag=etag, match_condition=MatchConditions.IfNotModified)
        except (ResourceNotFoundError, ResourceModifiedError):
            return False
        return True
    local_path = store.root / "gold" / path
    if not local_path.is_file():
        return False
    local_path.unlink()
    return True


def _revoke_token(token_hash: str) -> None:
    path = _path("tokens", token_hash)
    token, etag = _read(path)
    if token and not token.get("revoked"):
        token["revoked"] = True
        token["revoked_at"] = _iso(_now())
        _write(path, token, etag)


def _revoke(body: dict, restore: bool = False) -> dict:
    address = _email(body.get("email"))
    path = _path("consumers", _hash(address))
    member, etag = _read(path)
    if not member:
        raise ConsumerActionError("Konsumen tidak ditemukan.", 404)
    if restore:
        member["status"] = "active" if member.get("verified") else "pending"
        member["restored_at"] = _iso(_now())
    else:
        member["status"] = "revoked"
        member["revoked_at"] = _iso(_now())
        if member.get("current_token_hash"):
            _revoke_token(member["current_token_hash"])
    if not _write(path, member, etag):
        raise RuntimeError("Status konsumen berubah. Coba ulangi tindakan admin.")
    return {"status": member["status"]}


def validate_api_key(authorization: str | None) -> tuple[dict, int] | None:
    if not authorization or not authorization.lower().startswith("bearer "):
        return {"error": "Bearer token diperlukan."}, 401
    raw_token = authorization.split(None, 1)[1].strip()
    if not raw_token.startswith("lsh_"):
        return {"error": "Token API tidak valid atau kedaluwarsa."}, 401
    token_hash = _hash(raw_token)
    token_path = _path("tokens", token_hash)
    now = _now()
    window = now.strftime("%Y%m%d%H%M")

    for _ in range(5):
        token, etag = _read(token_path)
        if not token or token.get("revoked"):
            return {"error": "Token API sudah dicabut atau tidak valid."}, 401
        try:
            expires_at = datetime.fromisoformat(token["expires_at"])
        except (KeyError, TypeError, ValueError):
            return {"error": "Token API tidak valid atau kedaluwarsa."}, 401
        if expires_at <= now:
            return {"error": "Token API sudah kedaluwarsa. Minta tautan email baru."}, 401
        member, _ = _read(_path("consumers", token.get("email_hash", "")))
        if not member or member.get("status") != "active" or not member.get("verified"):
            return {"error": "Akses konsumen tidak aktif."}, 401

        count = token.get("minute_count", 0) if token.get("minute_window") == window else 0
        if count >= API_REQUESTS_PER_MINUTE:
            return {"error": "Batas 60 permintaan API per menit tercapai."}, 429
        token["minute_window"] = window
        token["minute_count"] = count + 1
        if _write(token_path, token, etag):
            return None

    return {"error": "Antrean permintaan token penuh. Coba lagi sesaat."}, 503


def consumer_action(action: str, body: dict) -> dict:
    normalized = action.strip().lower()
    if normalized == "register":
        return _register(body)
    if normalized == "verify":
        return _verify(body)
    if normalized == "revoke":
        return _revoke(body)
    if normalized == "restore":
        return _revoke(body, restore=True)
    raise ValueError("Aksi konsumen tidak dikenali.")
