-- Sentinel Curator DAO - Initial PostgreSQL schema (02-design)
-- Run against empty DB: psql $DATABASE_URL -f 001_initial_schema.sql

-- Enable UUID generation (PG13+ has gen_random_uuid() built-in)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- =============================================================================
-- proposals
-- =============================================================================
CREATE TABLE proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  blockchain_id VARCHAR(255) UNIQUE NOT NULL,
  url VARCHAR(2048) NOT NULL,
  submitter_address VARCHAR(255) NOT NULL,
  staking_amount BIGINT NOT NULL,
  status VARCHAR(50) NOT NULL,
  classification VARCHAR(50),
  submitted_at TIMESTAMP NOT NULL,
  finalized_at TIMESTAMP,
  profiling_report_ipfs_hash VARCHAR(255),
  risk_score SMALLINT,
  confidence_interval_min DECIMAL(5,2),
  confidence_interval_max DECIMAL(5,2),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_proposals_status ON proposals (status);
CREATE INDEX idx_proposals_url ON proposals (url);
CREATE INDEX idx_proposals_submitted_at ON proposals (submitted_at);

-- =============================================================================
-- votes
-- =============================================================================
CREATE TABLE votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  blockchain_id VARCHAR(255) UNIQUE NOT NULL,
  proposal_id UUID NOT NULL REFERENCES proposals(id),
  voter_address VARCHAR(255) NOT NULL,
  vote VARCHAR(50) NOT NULL,
  voted_at TIMESTAMP NOT NULL,
  tx_hash VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_votes_proposal_id ON votes (proposal_id);
CREATE INDEX idx_votes_voter_address ON votes (voter_address);
CREATE INDEX idx_votes_voted_at ON votes (voted_at);

-- =============================================================================
-- profiling_reports
-- =============================================================================
CREATE TABLE profiling_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id UUID NOT NULL REFERENCES proposals(id),
  ipfs_hash VARCHAR(255) UNIQUE NOT NULL,
  ssl_data JSONB,
  whois_data JSONB,
  server_behavior JSONB,
  ids_data JSONB,
  risk_score SMALLINT,
  anomalies JSONB,
  data_quality_score DECIMAL(5,2),
  generated_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_profiling_reports_proposal_id ON profiling_reports (proposal_id);
CREATE INDEX idx_profiling_reports_ipfs_hash ON profiling_reports (ipfs_hash);

-- =============================================================================
-- rewards
-- =============================================================================
CREATE TABLE rewards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id UUID NOT NULL REFERENCES proposals(id),
  recipient_address VARCHAR(255) NOT NULL,
  reward_amount BIGINT NOT NULL,
  reward_type VARCHAR(50) NOT NULL,
  base_reward BIGINT,
  heretic_bonus BIGINT,
  distributed_at TIMESTAMP,
  tx_hash VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_rewards_proposal_id ON rewards (proposal_id);
CREATE INDEX idx_rewards_recipient_address ON rewards (recipient_address);

-- =============================================================================
-- whitelist
-- =============================================================================
CREATE TABLE whitelist (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  url VARCHAR(2048) NOT NULL UNIQUE,
  domain VARCHAR(255) NOT NULL,
  classification_date TIMESTAMP NOT NULL,
  trust_score SMALLINT,
  vote_count INT,
  last_proposal_id UUID REFERENCES proposals(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_whitelist_domain ON whitelist (domain);
CREATE INDEX idx_whitelist_url ON whitelist (url);

-- =============================================================================
-- blacklist
-- =============================================================================
CREATE TABLE blacklist (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  url VARCHAR(2048) NOT NULL UNIQUE,
  domain VARCHAR(255) NOT NULL,
  classification_date TIMESTAMP NOT NULL,
  risk_score SMALLINT,
  vote_count INT,
  last_proposal_id UUID REFERENCES proposals(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_blacklist_domain ON blacklist (domain);
CREATE INDEX idx_blacklist_url ON blacklist (url);

-- =============================================================================
-- audit_logs
-- =============================================================================
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action VARCHAR(100) NOT NULL,
  actor_address VARCHAR(255),
  proposal_id UUID REFERENCES proposals(id),
  vote_id UUID REFERENCES votes(id),
  details JSONB,
  timestamp TIMESTAMP NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_audit_logs_action ON audit_logs (action);
CREATE INDEX idx_audit_logs_actor_address ON audit_logs (actor_address);
CREATE INDEX idx_audit_logs_timestamp ON audit_logs (timestamp);

-- =============================================================================
-- curator_metrics
-- =============================================================================
CREATE TABLE curator_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  curator_address VARCHAR(255) NOT NULL UNIQUE,
  total_votes INT DEFAULT 0,
  correct_votes INT DEFAULT 0,
  accuracy_rate DECIMAL(5,4),
  heretic_strength_wins INT DEFAULT 0,
  total_rewards BIGINT DEFAULT 0,
  last_vote_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_curator_metrics_curator_address ON curator_metrics (curator_address);
