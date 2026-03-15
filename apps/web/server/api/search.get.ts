import type { SearchResponse } from '../../types/search'

export default defineEventHandler(async (event): Promise<SearchResponse> => {
  const config = useRuntimeConfig()
  const apiBase = config.apiBase as string
  const query = getQuery(event)

  const params: Record<string, string | number | undefined> = {
    q: query.q as string | undefined,
    domain: query.domain as string | undefined,
    trust_score_min: query.trust_score_min !== undefined ? Number(query.trust_score_min) : undefined,
    trust_score_max: query.trust_score_max !== undefined ? Number(query.trust_score_max) : undefined,
    classification_date_from: query.classification_date_from as string | undefined,
    classification_date_to: query.classification_date_to as string | undefined,
    limit: query.limit !== undefined ? Number(query.limit) : 50,
    offset: query.offset !== undefined ? Number(query.offset) : undefined,
  }
  const filtered = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
  )

  return $fetch<SearchResponse>(`${apiBase}/api/v1/search`, { query: filtered })
})
