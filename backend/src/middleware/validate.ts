import { Request, Response, NextFunction } from "express";
import { z, ZodError } from "zod";
import { validationError } from "../lib/errors.js";

const createProposalSchema = z.object({
  url: z.string().url().max(2048),
  staking_amount: z.string().refine((s) => /^\d+$/.test(s), "数値である必要があります"),
  submitter_address: z.string().max(255).optional(),
});

const createVoteSchema = z.object({
  proposal_id: z.string().min(1).max(70),
  vote: z.enum(["whitelist", "blacklist", "abstain"]),
  signature: z.string().min(1),
  voter_address: z.string().max(255),
  timestamp: z.string().max(64).optional(),
});

export function validateCreateProposal(req: Request, _res: Response, next: NextFunction) {
  const result = createProposalSchema.safeParse(req.body);
  if (!result.success) {
    const details = (result.error as ZodError).flatten().fieldErrors;
    return next(validationError(details as Record<string, unknown>));
  }
  req.body = result.data;
  next();
}

export function validateCreateVote(req: Request, _res: Response, next: NextFunction) {
  const result = createVoteSchema.safeParse(req.body);
  if (!result.success) {
    const details = (result.error as ZodError).flatten().fieldErrors;
    return next(validationError(details as Record<string, unknown>));
  }
  req.body = result.data;
  next();
}

const uuidParamSchema = z.object({ id: z.string().uuid() });
const idParamSchema = z.object({ id: z.string().min(1).max(70) }); // UUID or blockchain_id (0x + hex)

export function validateProposalIdParam(req: Request, _res: Response, next: NextFunction) {
  const result = idParamSchema.safeParse(req.params);
  if (!result.success) {
    return next(validationError({ id: result.error.flatten().fieldErrors.id }));
  }
  next();
}
