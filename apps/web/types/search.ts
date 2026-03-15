export interface SearchResultItem {
  url: string
  domain: string
  classification: 'whitelist'
  trust_score: number
  vote_count: number
  last_classified: string
  confidence_interval: [number, number]
}

export interface SearchResponse {
  results: SearchResultItem[]
  total_count: number
  query_time_ms: number
}
