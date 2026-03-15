import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { RedisModule } from './redis/redis.module';
import { SearchModule } from './search/search.module';
import { ProposalsModule } from './proposals/proposals.module';

@Module({
  imports: [RedisModule, SearchModule, ProposalsModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
