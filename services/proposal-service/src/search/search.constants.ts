/**
 * Redis key prefixes for search index (design: Dragonfly/Redis schema).
 * search:whitelist:index -> ZSET (score=trust_score, member=url)
 * search:whitelist:metadata:{url} -> HASH (domain, classification_date, vote_count, trust_score)
 */
export const SEARCH_WHITELIST_INDEX = 'search:whitelist:index';
export const SEARCH_WHITELIST_METADATA_PREFIX = 'search:whitelist:metadata:';

/** Blacklist lookup (optional; for blacklist-warning endpoint). */
export const SEARCH_BLACKLIST_METADATA_PREFIX = 'search:blacklist:metadata:';

export const DEFAULT_PAGE_LIMIT = 20;
export const MAX_PAGE_LIMIT = 100;
