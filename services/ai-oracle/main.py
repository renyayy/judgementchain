from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from pipeline import run_pipeline
from report import build_report_summary

app = FastAPI()


class RunProfilingRequest(BaseModel):
    """Trigger profiling for a proposal (task A7)."""
    proposal_id: str
    url: str  # HttpUrl coerces to str; use str for flexibility (e.g. 0x-prefixed ids in path)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/api/v1/run-profiling")
def run_profiling(body: RunProfilingRequest):
    """
    Run profiling for the given proposal_id and url (task A7).
    proposal-service or Airflow can call this to trigger data collection and get
    a report summary to attach via POST /api/v1/proposals/:id/profiling-report.
    """
    proposal_id = (body.proposal_id or "").strip()
    url = (body.url or "").strip()
    if not proposal_id:
        raise HTTPException(400, detail={"code": "INVALID_INPUT", "message": "proposal_id is required"})
    if not url:
        raise HTTPException(400, detail={"code": "INVALID_INPUT", "message": "url is required"})
    if not url.startswith(("http://", "https://")):
        raise HTTPException(400, detail={"code": "INVALID_URL", "message": "url must be http or https"})

    raw = run_pipeline(url)
    summary = build_report_summary(raw)
    return {
        "proposal_id": proposal_id,
        "ipfs_hash": summary["ipfs_hash"],
        "risk_score": summary["risk_score"],
        "anomalies": summary["anomalies"],
        "data_sources": summary["data_sources"],
        "report": summary["report"],
    }