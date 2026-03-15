/**
 * Response types for search API (design: 02-design.md).
 */

export interface SearchResultItemDto {
  url: string;
  domain: string;
  classification: 'whitelist';
  trust_score: number;
  vote_count: number;
  last_classified: string;
  confidence_interval: [number, number];
}

export interface SearchResponseDto {
  results: SearchResultItemDto[];
  total_count: number;
  query_time_ms: number;
}

export interface BlacklistWarningResponseDto {
  url: string;
  status: 'blacklisted';
  risk_score: number;
  reason: string;
  warning_level: 'high' | 'medium' | 'low';
}
