import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import {
  SEARCH_WHITELIST_INDEX,
  SEARCH_WHITELIST_METADATA_PREFIX,
  SEARCH_BLACKLIST_METADATA_PREFIX,
  DEFAULT_PAGE_LIMIT,
  MAX_PAGE_LIMIT,
} from './search.constants';
import { SearchQueryDto } from './dto/search-query.dto';
import type {
  SearchResponseDto,
  SearchResultItemDto,
  BlacklistWarningResponseDto,
} from './dto/search-result.dto';

const REDIS_PROVIDER = 'REDIS_CLIENT';

export const RedisProvider = {
  provide: REDIS_PROVIDER,
  useFactory: (): Redis => {
    const url = process.env.REDIS_URL ?? 'redis://localhost:6379';
    return new Redis(url);
  },
};

function parseNum(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

function inDateRange(
  dateStr: string | undefined,
  from?: string,
  to?: string,
): boolean {
  if (!dateStr) return false;
  const t = new Date(dateStr).getTime();
  if (from !== undefined && from !== '') {
    if (t < new Date(from).getTime()) return false;
  }
  if (to !== undefined && to !== '') {
    if (t > new Date(to).getTime()) return false;
  }
  return true;
}

function matchesQuery(domain: string, q?: string): boolean {
  if (!q || !q.trim()) return true;
  const lower = q.trim().toLowerCase();
  return domain.toLowerCase().includes(lower);
}

function matchesDomain(domain: string, filter?: string): boolean {
  if (!filter || !filter.trim()) return true;
  const lower = filter.trim().toLowerCase();
  return domain.toLowerCase().includes(lower) || lower.includes(domain.toLowerCase());
}

@Injectable()
export class SearchService {
  constructor(@Inject(REDIS_PROVIDER) private readonly redis: Redis) {}

  async search(query: SearchQueryDto): Promise<SearchResponseDto> {
    const start = Date.now();
    const limit = Math.min(
      Math.max(1, parseNum(query.limit) ?? DEFAULT_PAGE_LIMIT),
      MAX_PAGE_LIMIT,
    );
    const offset = Math.max(0, parseNum(query.offset) ?? 0);
    const minScore = parseNum(query.trust_score_min);
    const maxScore = parseNum(query.trust_score_max);
    const scoreMin = minScore !== undefined ? minScore : 0;
    const scoreMax = maxScore !== undefined ? maxScore : 100;

    const urls =
      minScore !== undefined || maxScore !== undefined
        ? await this.redis.zrangebyscore(
            SEARCH_WHITELIST_INDEX,
            scoreMin,
            scoreMax,
            'LIMIT',
            offset,
            limit + 500,
          )
        : await this.redis.zrange(
            SEARCH_WHITELIST_INDEX,
            offset,
            offset + limit + 500 - 1,
          );

    if (urls.length === 0) {
      const total = await this.redis.zcard(SEARCH_WHITELIST_INDEX);
      return {
        results: [],
        total_count: total,
        query_time_ms: Date.now() - start,
      };
    }

    const pipe = this.redis.pipeline();
    for (const url of urls) {
      pipe.hgetall(SEARCH_WHITELIST_METADATA_PREFIX + url);
    }
    const replies = await pipe.exec();
    const results: SearchResultItemDto[] = [];
    const from = query.classification_date_from;
    const to = query.classification_date_to;

    for (let i = 0; i < urls.length; i++) {
      const url = urls[i];
      const meta = replies?.[i]?.[1] as Record<string, string> | undefined;
      if (!meta || typeof meta !== 'object') continue;

      const domain = meta.domain ?? '';
      const classification_date = meta.classification_date ?? '';
      const vote_count = parseInt(meta.vote_count ?? '0', 10);
      const trust_score = parseInt(meta.trust_score ?? '0', 10);

      if (!matchesQuery(domain, query.q)) continue;
      if (!matchesDomain(domain, query.domain)) continue;
      if (!inDateRange(classification_date, from, to)) continue;

      results.push({
        url,
        domain,
        classification: 'whitelist',
        trust_score,
        vote_count,
        last_classified: classification_date,
        confidence_interval: [trust_score / 100 - 0.05, trust_score / 100 + 0.05],
      });
      if (results.length >= limit) break;
    }

    const total_count =
      !query.q && !query.domain && !from && !to
        ? await this.redis.zcard(SEARCH_WHITELIST_INDEX)
        : results.length;

    return {
      results,
      total_count,
      query_time_ms: Date.now() - start,
    };
  }

  async getBlacklistWarning(url: string): Promise<BlacklistWarningResponseDto | null> {
    if (!url?.trim()) return null;
    const key = SEARCH_BLACKLIST_METADATA_PREFIX + url.trim();
    const meta = await this.redis.hgetall(key);
    if (!meta || Object.keys(meta).length === 0) return null;
    return {
      url: url.trim(),
      status: 'blacklisted',
      risk_score: parseInt(meta.risk_score ?? '0', 10),
      reason: meta.reason ?? 'ブラックリストに登録されています',
      warning_level: (meta.warning_level as 'high' | 'medium' | 'low') ?? 'high',
    };
  }
}
