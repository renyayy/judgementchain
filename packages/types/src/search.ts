/**
 * 検索 API 共通型（02-design 検索エンジンコンポーネント）
 */

export type Classification = 'whitelist' | 'blacklist';

export interface SearchResultItem {
  url: string;
  domain: string;
  classification: Classification;
  trust_score: number;
  vote_count: number;
  last_classified: string; // ISO8601
  confidence_interval: [number, number];
}

export interface SearchResponse {
  results: SearchResultItem[];
  total_count: number;
  query_time_ms: number;
}

export type BlacklistWarningLevel = 'low' | 'medium' | 'high' | 'critical';

export interface BlacklistWarningResponse {
  url: string;
  status: 'blacklisted';
  risk_score: number;
  reason: string;
  warning_level: BlacklistWarningLevel;
}
