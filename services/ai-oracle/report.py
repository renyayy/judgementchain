"""
Build profiling report summary from pipeline output for proposal-service (AttachProfilingDto).
Task A2/A7: risk_score placeholder, data_sources status, anomalies (minimal).
"""
import hashlib
import json
from typing import Any


def _data_sources_status(raw: dict[str, Any]) -> dict[str, str]:
    missing = set(raw.get("data_quality", {}).get("missing_fields", []))
    return {
        "ssl": "valid" if raw.get("ssl_data") and "ssl" not in missing else "missing",
        "whois": "valid" if raw.get("whois_data") and "whois" not in missing else "missing",
        "server": "valid" if raw.get("server_behavior") and "server" not in missing else "missing",
        "ids": "no_alerts",  # Phase 1 stub
    }


def _placeholder_risk_score(raw: dict[str, Any]) -> int:
    """0-100 from data_quality and simple heuristics (A4 full scorer not yet)."""
    q = raw.get("data_quality", {}).get("overall_score", 0) or 0
    base = int((1 - q) * 40)  # more missing -> higher risk
    ssl = raw.get("ssl_data") or {}
    if ssl.get("self_signed"):
        base = min(100, base + 30)
    if ssl.get("certificate_age_days") is not None and ssl["certificate_age_days"] and ssl["certificate_age_days"] < 7:
        base = min(100, base + 15)
    whois = raw.get("whois_data") or {}
    if whois.get("domain_age_days") is not None and whois["domain_age_days"] is not None and whois["domain_age_days"] < 30:
        base = min(100, base + 20)
    return min(100, base)


def _anomalies(raw: dict[str, Any]) -> list[str]:
    """Minimal rule-based anomalies (A5 full later)."""
    out: list[str] = []
    whois = raw.get("whois_data") or {}
    if whois.get("domain_age_days") is not None and whois["domain_age_days"] is not None and whois["domain_age_days"] < 30:
        out.append("new_domain")
    ssl = raw.get("ssl_data") or {}
    if ssl.get("self_signed"):
        out.append("self_signed_certificate")
    return out


def build_report_summary(raw: dict[str, Any]) -> dict[str, Any]:
    """Return dict compatible with proposal-service AttachProfilingDto + report_ref."""
    risk = _placeholder_risk_score(raw)
    data_sources = _data_sources_status(raw)
    anomalies = _anomalies(raw)
    payload = {
        "url": raw.get("url"),
        "collection_timestamp": raw.get("collection_timestamp"),
        "risk_score": risk,
        "anomalies": anomalies,
        "data_sources": data_sources,
        "data_quality": raw.get("data_quality"),
        "ssl_data": raw.get("ssl_data"),
        "whois_data": raw.get("whois_data"),
        "server_behavior": raw.get("server_behavior"),
        "ids_data": raw.get("ids_data"),
    }
    # Report reference (IPFS hash placeholder until A6)
    report_json = json.dumps(payload, sort_keys=True, default=str)
    report_ref = "sha256:" + hashlib.sha256(report_json.encode()).hexdigest()
    return {
        "ipfs_hash": report_ref,
        "risk_score": risk,
        "anomalies": anomalies,
        "data_sources": data_sources,
        "report": payload,
    }
