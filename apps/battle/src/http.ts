import type { NextFunction, Request, RequestHandler, Response } from "express";
import { bearerToken, verifySession, type SessionClaims } from "@parallax/shared/server";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      session?: SessionClaims;
    }
  }
}

export function sendError(res: Response, status: number, message: string, code?: string) {
  return res.status(status).json({ error: { message, type: status >= 500 ? "server_error" : "invalid_request_error", ...(code ? { code } : {}) } });
}

export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };

/** Battles and votes need a session token from the gateway (a guest token is fine). */
export function requireSession(req: Request, res: Response, next: NextFunction) {
  const token = bearerToken(req.header("authorization"));
  const claims = token ? verifySession(token) : null;
  if (!claims) return sendError(res, 401, "Sign in or continue as a guest to battle.", "login_required");
  req.session = claims;
  next();
}
