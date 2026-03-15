/**
 * Query params for GET /api/v1/search (design: 02-design.md).
 */
export class SearchQueryDto {
  /** Search query (matches domain/metadata). */
  q?: string;
  /** Filter by domain. */
  domain?: string;
  /** Trust score min 0-100. */
  trust_score_min?: number;
  /** Trust score max 0-100. */
  trust_score_max?: number;
  /** Classification date range start (ISO8601). */
  classification_date_from?: string;
  /** Classification date range end (ISO8601). */
  classification_date_to?: string;
  /** Page size (pagination). */
  limit?: number;
  /** Offset (pagination). */
  offset?: number;
}
