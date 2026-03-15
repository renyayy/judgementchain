"""SSL certificate collector: issuer, expiry, chain (task A2)."""
import ssl
import socket
import logging
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlparse

from .retry import with_retry

logger = logging.getLogger(__name__)
DEFAULT_TIMEOUT = 10


def _collect_ssl_impl(host: str, port: int) -> dict[str, Any]:
    context = ssl.create_default_context()
    with socket.create_connection((host, port), timeout=DEFAULT_TIMEOUT) as sock:
        with context.wrap_socket(sock, server_hostname=host) as ssock:
            cert = ssock.getpeercert()
    # cert is a dict with 'subject', 'issuer', 'notBefore', 'notAfter', etc.
    issuer = _get_cn(cert.get("issuer", []))
    not_after = cert.get("notAfter")
    not_before = cert.get("notBefore")
    exp_dt = _parse_openssl_date(not_after) if not_after else None
    start_dt = _parse_openssl_date(not_before) if not_before else None
    cert_age_days = None
    if start_dt:
        cert_age_days = (datetime.now(timezone.utc) - start_dt).days
    chain_valid = True  # getpeercert() raises if chain invalid in default context
    return {
        "issuer": issuer or "unknown",
        "expiration": exp_dt.isoformat() if exp_dt else None,
        "not_before": start_dt.isoformat() if start_dt else None,
        "certificate_age_days": cert_age_days,
        "chain_valid": chain_valid,
        "self_signed": _is_self_signed(cert),
    }


def _get_cn(name_entries: tuple[Any, ...] | list[Any]) -> str | None:
    """Extract commonName from subject/issuer (nested tuple structure from getpeercert())."""
    for item in name_entries or []:
        pair = item[0] if isinstance(item, (list, tuple)) and len(item) >= 1 else item
        if isinstance(pair, (list, tuple)) and len(pair) == 2:
            k, v = pair
            if k == "commonName":
                return v
    return None


def _parse_openssl_date(s: str) -> datetime | None:
    """Parse OpenSSL date format (e.g. 'Jan 15 00:00:00 2025 GMT')."""
    try:
        return datetime.strptime(s, "%b %d %H:%M:%S %Y %Z").replace(tzinfo=timezone.utc)
    except (ValueError, TypeError):
        return None


def _is_self_signed(cert: dict) -> bool:
    try:
        subj = _get_cn(cert.get("subject", []))
        iss = _get_cn(cert.get("issuer", []))
        return bool(subj and iss and subj == iss)
    except Exception:
        return False


def collect_ssl(url: str) -> tuple[dict[str, Any] | None, list[str]]:
    """
    Collect SSL certificate data for url. Returns (data, missing_errors).
    missing_errors is non-empty when collection failed (documented for report).
    """
    try:
        parsed = urlparse(url)
        host = parsed.hostname or parsed.netloc or ""
        port = parsed.port or (443 if parsed.scheme == "https" else 443)
        if not host:
            return (None, ["invalid url: no host"])
    except Exception as e:
        return (None, [f"url parse error: {e}"])

    def _do() -> dict[str, Any]:
        return _collect_ssl_impl(host, port)

    return with_retry("ssl_collector", _do)
