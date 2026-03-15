"""
Data collection pipeline: SSL, WHOIS, server (task A2).
Runs collectors with max 3 retries each; documents missing data.
"""
import logging
from datetime import datetime, timezone
from typing import Any

from collectors.ssl_collector import collect_ssl
from collectors.whois_collector import collect_whois
from collectors.server_collector import collect_server

logger = logging.getLogger(__name__)


def run_pipeline(url: str) -> dict[str, Any]:
    """
    Run SSL, WHOIS, and server collectors. Return aggregated raw data and
    document missing/failed sources in data_quality.missing_fields and
    data_quality.validation_errors.
    """
    collection_timestamp = datetime.now(timezone.utc).isoformat()
    missing: list[str] = []
    validation_errors: list[str] = []

    ssl_data, ssl_errors = collect_ssl(url)
    if ssl_data is None:
        missing.append("ssl")
        validation_errors.extend(ssl_errors)

    whois_data, whois_errors = collect_whois(url)
    if whois_data is None:
        missing.append("whois")
        validation_errors.extend(whois_errors)

    server_data, server_errors = collect_server(url)
    if server_data is None:
        missing.append("server")
        validation_errors.extend(server_errors)

    # IDs stub: not implemented in Phase 1 (task A3)
    ids_data: dict[str, Any] = {
        "malware_signatures": 0,
        "phishing_indicators": 0,
        "known_c2": False,
        "data_sources": [],
        "missing": "IDS integration not implemented (Phase 1 stub)",
    }

    collected = 3 - len(missing)  # ssl, whois, server
    overall_quality = collected / 3.0 if collected else 0.0

    return {
        "url": url,
        "collection_timestamp": collection_timestamp,
        "ssl_data": ssl_data,
        "whois_data": whois_data,
        "server_behavior": server_data,
        "ids_data": ids_data,
        "data_quality": {
            "overall_score": round(overall_quality, 2),
            "missing_fields": missing,
            "validation_errors": validation_errors,
        },
    }
