import { Router, Request, Response, NextFunction } from "express";
import { prisma } from "../lib/db.js";

const router = Router();

/** 3.6.1 GET /api/search - ホワイトリスト検索（ブラックリストは含めない） */
router.get("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const q = (req.query.q as string) ?? "";
    const domain = (req.query.domain as string) ?? undefined;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const min_trust_score = req.query.min_trust_score != null ? Number(req.query.min_trust_score) : undefined;
    const max_trust_score = req.query.max_trust_score != null ? Number(req.query.max_trust_score) : undefined;
    const sort = (req.query.sort as string) ?? "trust_score_desc";

    const where: Record<string, unknown> = {};
    if (domain) where.domain = domain;
    if (min_trust_score != null || max_trust_score != null) {
      where.trustScore = {
        ...(min_trust_score != null && { gte: min_trust_score }),
        ...(max_trust_score != null && { lte: max_trust_score }),
      };
    }
    if (q) {
      where.OR = [
        { url: { contains: q, mode: "insensitive" } },
        { domain: { contains: q, mode: "insensitive" } },
      ];
    }

    const orderBy: Record<string, string> =
      sort === "trust_score_asc"
        ? { trustScore: "asc" }
        : sort === "trust_score_desc"
          ? { trustScore: "desc" }
          : { classificationDate: "desc" };

    const [results, total_count] = await Promise.all([
      prisma.whitelist.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.whitelist.count({ where }),
    ]);

    res.json({
      results: results.map((r) => ({
        url: r.url,
        domain: r.domain,
        trust_score: r.trustScore,
        vote_count: r.voteCount,
        last_classified: r.classificationDate.toISOString(),
      })),
      total_count,
      page,
      limit,
    });
  } catch (e) {
    next(e);
  }
});

export default router;
