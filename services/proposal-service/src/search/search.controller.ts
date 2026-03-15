import { Controller, Get, Query, NotFoundException } from '@nestjs/common';
import { SearchService } from './search.service';
import { SearchQueryDto } from './dto/search-query.dto';

@Controller('search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  /**
   * GET /api/v1/search
   * Whitelist-only search with optional filters (design: 02-design.md).
   */
  @Get()
  async search(
    @Query('q') q?: string,
    @Query('domain') domain?: string,
    @Query('trust_score_min') trustScoreMin?: string,
    @Query('trust_score_max') trustScoreMax?: string,
    @Query('classification_date_from') classificationDateFrom?: string,
    @Query('classification_date_to') classificationDateTo?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const query: SearchQueryDto = {
      q,
      domain,
      trust_score_min: trustScoreMin !== undefined && trustScoreMin !== '' ? Number(trustScoreMin) : undefined,
      trust_score_max: trustScoreMax !== undefined && trustScoreMax !== '' ? Number(trustScoreMax) : undefined,
      classification_date_from: classificationDateFrom,
      classification_date_to: classificationDateTo,
      limit: limit !== undefined && limit !== '' ? Number(limit) : undefined,
      offset: offset !== undefined && offset !== '' ? Number(offset) : undefined,
    };
    return this.searchService.search(query);
  }

  /**
   * GET /api/v1/search/blacklist-warning
   * Returns blacklist warning for given URL if listed (design: 02-design.md).
   */
  @Get('blacklist-warning')
  async blacklistWarning(@Query('url') url?: string) {
    if (!url?.trim()) {
      throw new NotFoundException({
        error: {
          code: 'MISSING_PARAMETER',
          message: 'url クエリパラメータが必要です',
          timestamp: new Date().toISOString(),
        },
      });
    }
    const warning = await this.searchService.getBlacklistWarning(url);
    if (!warning) {
      throw new NotFoundException({
        error: {
          code: 'NOT_BLACKLISTED',
          message: '指定されたURLはブラックリストに登録されていません',
          details: { url: url.trim() },
          timestamp: new Date().toISOString(),
        },
      });
    }
    return warning;
  }
}
