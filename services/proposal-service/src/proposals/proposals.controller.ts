import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ProposalsService } from './proposals.service';
import { VotesService } from '../votes/votes.service';
import { CreateProposalDto } from './dto/create-proposal.dto';
import type { AttachProfilingDto } from './dto/attach-profiling.dto';

/**
 * Proposals API (tasks S3, S4, S5, S6; design: 02-design.md).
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
   */
  @Get(':id/votes')
  async getVotes(@Param('id') id: string) {
    return this.votesService.getByProposal(id);
  }

  /**
   * POST /api/v1/proposals/:id/profiling-report — attach report, transition → voting_ready (task S5).
   */
  @Post(':id/profiling-report')
  async attachProfilingReport(
    @Param('id') id: string,
    @Body() dto: AttachProfilingDto,
  ) {
    return this.proposalsService.attachProfilingReport(id, dto);
  }

  /**
   * POST /api/v1/proposals/:id/start-voting — start round, transition → voting_active (task S5).
   */
  @Post(':id/start-voting')
  async startVotingRound(
    @Param('id') id: string,
    @Body() body?: { start_time?: string; end_time?: string },
  ) {
    return this.proposalsService.startVotingRound(id, body);
  }

  /**
   * POST /api/v1/proposals/:id/finalize — compute consensus, transition → consensus_reached (task S5).
   */
  @Post(':id/finalize')
  async finalizeVoting(@Param('id') id: string) {
    return this.proposalsService.finalizeVoting(id);
  }

  /**
   * GET /api/v1/proposals/:id — proposal detail with optional profiling_report and voting_round (task S4).
   */
  @Get(':id')
  async getById(@Param('id') id: string) {
    return this.proposalsService.getById(id);
  }
}
