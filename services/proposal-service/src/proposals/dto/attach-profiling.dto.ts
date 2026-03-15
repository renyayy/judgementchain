/**
 * Body for attaching profiling report and transitioning to voting_ready (task S5, ai-oracle → proposal-service).
 */
export interface AttachProfilingDto {
  ipfs_hash: string;
  risk_score: number;
  anomalies?: string[];
  data_sources?: {
    ssl?: string;
    whois?: string;
    server?: string;
    ids?: string;
  };
}
