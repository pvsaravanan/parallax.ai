import "dotenv/config";
import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import { pool } from "./db/index.js";
import { sendError } from "./http.js";
import { battleRouter } from "./routes/battle.js";
import { exportRouter } from "./routes/export.js";
import { leaderboardRouter } from "./routes/leaderboard.js";
import { statsRouter } from "./routes/stats.js";
import { syncCatalog } from "./services/catalogSync.js";
import { startExportJob } from "./services/export.js";
import { lastRefresh, startEloJob } from "./services/leaderboard.js";

const app = express();
app.disable("x-powered-by");
app.use(cors({ origin: (process.env.WEB_ORIGIN ?? "http://localhost:3000").split(",") }));
app.use(express.json({ limit: "2mb" }));

app.get("/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", service: "battle", db: "connected", eloRefreshedAt: lastRefresh()?.toISOString() ?? null });
  } catch {
    res.status(500).json({ status: "error", service: "battle", db: "disconnected" });
  }
});

app.use(battleRouter);
app.use(leaderboardRouter);
app.use(statsRouter);
app.use(exportRouter);

app.use((_req, res) => sendError(res, 404, "Not found."));

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  if (err?.type === "entity.parse.failed") return sendError(res, 400, "Request body is not valid JSON.");
  console.error(err);
  if (res.headersSent) return res.end();
  sendError(res, 500, "Internal server error.");
});

const port = process.env.PORT ? Number(process.env.PORT) : 4001;
app.listen(port, async () => {
  console.log(`Battle engine listening on http://localhost:${port}`);
  try {
    const r = await syncCatalog();
    console.log(`[catalog] synced: ${r.added} added, ${r.deactivated} retired, ${r.reactivated} reactivated`);
  } catch (err) {
    console.error("[catalog] sync failed:", err);
  }
  // README: the ELO batch job refreshes the leaderboard every 5 minutes.
  startEloJob(Number(process.env.ELO_INTERVAL_MS ?? 5 * 60_000));
  if (process.env.EXPORT_JOB !== "0") startExportJob();
});
