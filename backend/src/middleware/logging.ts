import { Request, Response, NextFunction } from "express";

function maskBody(body: unknown): unknown {
  if (body == null || typeof body !== "object") return body;
  const o = { ...(body as Record<string, unknown>) };
  if ("signature" in o) o.signature = "[REDACTED]";
  if ("password" in o) o.password = "[REDACTED]";
  return o;
}

export function loggingMiddleware(req: Request, res: Response, next: NextFunction) {
  const start = Date.now();
  const log = () => {
    const ms = Date.now() - start;
    const level = res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info";
    const payload = {
      method: req.method,
      url: req.originalUrl,
      status: res.statusCode,
      ms,
      query: Object.keys(req.query).length ? req.query : undefined,
      ...(req.method !== "GET" && req.body && Object.keys(req.body).length
        ? { body: maskBody(req.body) }
        : {}),
    };
    if (level === "error") console.error(JSON.stringify(payload));
    else if (level === "warn") console.warn(JSON.stringify(payload));
    else console.log(JSON.stringify(payload));
  };
  res.on("finish", log);
  next();
}
