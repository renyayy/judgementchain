"""Server behavior collector: headers, server type, HTTP status (task A2)."""
import logging
import time
from typing import Any

import requests

from .retry import with_retry

logger = logging.getLogger(__name__)
DEFAULT_TIMEOUT = 15


def _collect_server_impl(url: str) -> dict[str, Any]:
    start = time.perf_counter()
    resp = requests.get(
        url,
        timeout=DEFAULT_TIMEOUT,
        allow_redirects=True,
        headers={"User-Agent": "SentinelCuratorDAO/1.0"},
    )
    elapsed_ms = int((time.perf_counter() - start) * 1000)
    server = resp.headers.get("Server", "unknown")
    security_headers = [
        h
        for h in (
            "strict-transport-security",
            "x-frame-options",
            "x-content-type-options",
            "content-security-policy",
        )
        if h in [k.lower() for k in resp.headers.keys()]
    ]
    redirect_count = len(resp.history)
    return {
        "server_type": server,
        "response_time_ms": elapsed_ms,
        "http_status": resp.status_code,
        "redirect_chain_length": redirect_count,
        "security_headers": security_headers,
    }


def collect_server(url: str) -> tuple[dict[str, Any] | None, list[str]]:
    """
    Collect server behavior for url. Returns (data, missing_errors).
    """
    def _do() -> dict[str, Any]:
        return _collect_server_impl(url)

    return with_retry("server_collector", _do)
