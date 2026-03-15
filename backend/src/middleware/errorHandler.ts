import { Request, Response, NextFunction } from "express";
import { AppError } from "../lib/errors.js";

export function globalErrorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  if (err instanceof AppError) {
    res.status(err.statusCode).json(err.toJSON());
    return;
  }
  console.error(err);
  const code = process.env.NODE_ENV === "production" ? "INTERNAL_ERROR" : "INTERNAL_ERROR";
  const message =
    process.env.NODE_ENV === "production"
      ? "内部エラーが発生しました"
      : err instanceof Error ? err.message : "Unknown error";
  res.status(500).json({
    error: { code, message },
  });
}
