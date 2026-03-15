import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ProposalsService } from './proposals.service';
import { CreateProposalDto } from './dto/create-proposal.dto';

/**
 * Proposals API (tasks S3, S4; design: 02-design.md).
 */
@Controller('proposals')
export class ProposalsController {
  constructor(private readonly proposalsService: ProposalsService) {}

  @Post()
  async create(@Body() dto: CreateProposalDto) {
    return this.proposalsService.create(dto);
  }

  /**
   * GET /api/v1/proposals/:id — proposal detail with optional profiling_report and voting_round (task S4).
   */
  @Get(':id')
  async getById(@Param('id') id: string) {
    return this.proposalsService.getById(id);
  }
}
