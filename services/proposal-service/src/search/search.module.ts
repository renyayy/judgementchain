import { Module } from '@nestjs/common';
import { SearchController } from './search.controller';
import { SearchService, RedisProvider } from './search.service';

@Module({
  controllers: [SearchController],
  providers: [RedisProvider, SearchService],
})
export class SearchModule {}
