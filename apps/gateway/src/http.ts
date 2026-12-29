import type { NextFunction, Request, RequestHandler, Response } from "express";

/** OpenAI-style error body. */
export function sendError(res: Response, status: number, message: string, code?: string) {
  const type =
    status === 401 ? "authentication_error"
    : status === 429 ? "rate_limit_error"
    : status >= 500 ? "server_error"
    : "invalid_request_error";
  return res.status(status).json({ error: { message, type, ...(code ? { code } : {}) } });
}

/** Express 4 does not catch rejected promises: route them to the error handler. */
export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };
