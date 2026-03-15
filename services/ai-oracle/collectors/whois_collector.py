"""WHOIS collector: domain age, registrar, registration date (task A2)."""
import logging
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlparse

import whois  # python-whois

from .retry import with_retry

logger = logging.getLogger(__name__)


def _collect_whois_impl(domain: str) -> dict[str, Any]:
    w = whois.whois(domain)
    creation = w.creation_date
    if isinstance(creation, list):
        creation = creation[0] if creation else None
    expiry = w.expiration_date
    if isinstance(expiry, list):
        expiry = expiry[0] if expiry else None
    reg_date = creation
    domain_age_days = None
    if reg_date:
        if reg_date.tzinfo is None:
            reg_date = reg_date.replace(tzinfo=timezone.utc)
        domain_age_days = (datetime.now(timezone.utc) - reg_date).days
    return {
        "domain_age_days": domain_age_days,
        "registrar": getattr(w, "registrar", None) or "unknown",
        "registration_date": reg_date.isoformat() if reg_date else None,
        "expiration_date": expiry.isoformat() if expiry else None,
        "privacy_protected": bool(
            getattr(w, "privacy_protection", False)
            or (getattr(w, "name_servers", []) and "privacy" in str(w.name_servers).lower()),
        ),
    }


def collect_whois(url: str) -> tuple[dict[str, Any] | None, list[str]]:
    """
    Collect WHOIS data for url's domain. Returns (data, missing_errors).
    """
    try:
        parsed = urlparse(url)
        domain = parsed.hostname or parsed.netloc or ""
        if not domain:
            return (None, ["invalid url: no host"])
        # strip port if present
        if ":" in domain:
            domain = domain.split(":")[0]
    except Exception as e:
        return (None, [f"url parse error: {e}"])

    def _do() -> dict[str, Any]:
        return _collect_whois_impl(domain)

    return with_retry("whois_collector", _do)
