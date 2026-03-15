import { Body, Controller, Post, BadRequestException } from '@nestjs/common';
import { VotesService } from './votes.service';
import { CreateVoteDto } from './dto/create-vote.dto';

/**
 * Votes API: POST /api/v1/votes (task S6; 02-design 投票エンジン).
 */
@Controller('votes')
export class VotesController {
  constructor(private readonly votesService: VotesService) {}

  @Post()
  async create(@Body() dto: CreateVoteDto) {
    const voter = dto.voter?.trim();
    if (!voter) {
      throw new BadRequestException({
        error: {
          code: 'INVALID_INPUT',
          message: 'voter（投票者アドレス）は必須です',
          details: { field: 'voter' },
          timestamp: new Date().toISOString(),
        },
      });
    }
    return this.votesService.submit(
      dto.proposal_id,
      dto.vote,
      dto.signature,
      voter,
    );
  }
}
