// design.md エラーハンドリング準拠

export type ErrorCode =
  | "INSUFFICIENT_STAKING"
  | "INVALID_URL"
  | "VALIDATION_ERROR"
  | "INVALID_SIGNATURE"
  | "PROPOSAL_NOT_FOUND"
  | "VOTE_CONFLICT"
  | "INTERNAL_ERROR";

export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: ErrorCode,
    message: string,
    public readonly details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "AppError";
  }

  toJSON() {
    return {
      error: {
        code: this.code,
        message: this.message,
        ...(this.details && { details: this.details }),
      },
    };
  }
}

export function insufficientStaking(required: string, provided: string) {
  return new AppError(400, "INSUFFICIENT_STAKING", "ステーキング額が最小要件を下回っています", {
    required,
    provided,
  });
}

export function invalidSignature() {
  return new AppError(401, "INVALID_SIGNATURE", "無効な署名です");
}

export function proposalNotFound() {
  return new AppError(404, "PROPOSAL_NOT_FOUND", "提案が見つかりません");
}

export function voteConflict() {
  return new AppError(409, "VOTE_CONFLICT", "既に投票済みです");
}

export function validationError(details: Record<string, unknown>) {
  return new AppError(400, "VALIDATION_ERROR", "入力が不正です", details);
}

export function invalidUrl() {
  return new AppError(400, "INVALID_URL", "URL形式が不正です");
}
