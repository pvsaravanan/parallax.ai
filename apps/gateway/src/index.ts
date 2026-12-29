import "dotenv/config";
import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import { pool } from "./db/index.js";
import { sendError } from "./http.js";
import { meteringMiddleware } from "./middleware/metering.js";
import { authRouter } from "./routes/auth.js";
import { chatRouter } from "./routes/chat.js";
import { keysRouter } from "./routes/keys.js";
import { modelsRouter } from "./routes/models.js";
import { usageRouter } from "./routes/usage.js";

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", process.env.TRUST_PROXY === "1" ? 1 : false);
app.use(cors({ origin: (process.env.WEB_ORIGIN ?? "http://localhost:3000").split(","), exposedHeaders: ["X-Parallax-Provider"] }));
app.use(express.json({ limit: "2mb" }));
app.use(meteringMiddleware);

app.get("/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", service: "gateway", db: "connected" });
  } catch {
    res.status(500).json({ status: "error", service: "gateway", db: "disconnected" });
  }
});

app.use(authRouter);
app.use(modelsRouter);
app.use(chatRouter);
app.use(keysRouter);
app.use(usageRouter);

app.use((_req, res) => sendError(res, 404, "Not found."));

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  if (err?.type === "entity.parse.failed") return sendError(res, 400, "Request body is not valid JSON.");
  if (err?.type === "entity.too.large") return sendError(res, 413, "Request body is too large.");
  console.error(err);
  if (res.headersSent) return res.end();
  sendError(res, 500, "Internal server error.");
});

const port = process.env.PORT ? Number(process.env.PORT) : 4000;
app.listen(port, () => {
  console.log(`Gateway listening on http://localhost:${port}`);
});
