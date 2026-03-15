import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ProposalsService } from './proposals.service';
import { VotesService } from '../votes/votes.service';
import { CreateProposalDto } from './dto/create-proposal.dto';

/**
 * Proposals API (tasks S3, S4, S6; design: 02-design.md).
 */
@Controller('proposals')
export class ProposalsController {
  constructor(
    private readonly proposalsService: ProposalsService,
    private readonly votesService: VotesService,
  ) {}

  @Post()
  async create(@Body() dto: CreateProposalDto) {
    return this.proposalsService.create(dto);
  }

  /**
   * GET /api/v1/proposals/:id/votes — vote distribution, consensus, voting_round (task S6).
   * Declared before :id so that "votes" is not captured as id.
   */
  @Get(':id/votes')
  async getVotes(@Param('id') id: string) {
    return this.votesService.getByProposal(id);
  }

  /**
   * GET /api/v1/proposals/:id — proposal detail with optional profiling_report and voting_round (task S4).
   */
  @Get(':id')
  async getById(@Param('id') id: string) {
    return this.proposalsService.getById(id);
  }
}
