/**
 * API エラーレスポンス型（02-design エラーハンドリング）
 */

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
    timestamp: string; // ISO8601
  };
}
