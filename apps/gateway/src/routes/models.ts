import { Router } from "express";
import { and, eq, gte, sql } from "drizzle-orm";
import { MODEL_CATALOG, getCatalogModel, type ModelListEntry, type ModelMetricsResponse } from "@parallax/shared";
import { db } from "../db/index.js";
import { inferenceMetrics } from "../db/schema.js";
import { asyncHandler, sendError } from "../http.js";
import { isModelAvailable } from "../providers/index.js";

export const modelsRouter = Router();

// Fixed so the response is stable across restarts (OpenAI's `created` is informational).
const CATALOG_CREATED = 1735689600;

function toEntry(m: (typeof MODEL_CATALOG)[number]): ModelListEntry {
  return {
    id: m.id,
    object: "model",
    created: CATALOG_CREATED,
    owned_by: m.organization,
    display_name: m.displayName,
    family: m.family,
    version: m.version,
    parameters: m.parameters,
    architecture: m.architecture,
    context_window: m.contextWindow,
    license: m.license,
    available: isModelAvailable(m),
    retired: m.retired ?? null,
  };
}

// Public: the catalog is not secret, and the web app lists it before sign-in.
// Retired models are left out unless ?include_retired=1 (they can no longer be called).
modelsRouter.get("/v1/models", (req, res) => {
  const all = req.query.include_retired === "1";
  res.json({ object: "list", data: MODEL_CATALOG.filter((m) => all || !m.retired).map(toEntry) });
});

// Model ids contain a slash, so match the rest of the path.
modelsRouter.get(/^\/v1\/models\/(.+)\/metrics$/, asyncHandler(async (req, res) => {
  const id = decodeURIComponent((req.params as Record<string, string>)[0]);
  if (!getCatalogModel(id)) return sendError(res, 404, `The model '${id}' does not exist.`);
  const windowDays = 7;
  const since = new Date(Date.now() - windowDays * 86_400_000);
  const [row] = await db
    .select({
      requests: sql<number>`count(*)::int`,
      errors: sql<number>`count(*) filter (where not ${inferenceMetrics.ok})::int`,
      p50Ttft: sql<number | null>`percentile_cont(0.5) within group (order by ${inferenceMetrics.ttftMs})`,
      p50Latency: sql<number | null>`percentile_cont(0.5) within group (order by ${inferenceMetrics.latencyMs})`,
      tps: sql<number | null>`avg(${inferenceMetrics.completionTokens} * 1000.0 / nullif(${inferenceMetrics.latencyMs} - coalesce(${inferenceMetrics.ttftMs}, 0), 0)) filter (where ${inferenceMetrics.ok} and ${inferenceMetrics.completionTokens} > 0)`,
    })
    .from(inferenceMetrics)
    .where(and(eq(inferenceMetrics.modelId, id), gte(inferenceMetrics.createdAt, since)));
  const round = (v: unknown) => (v == null ? null : Math.round(Number(v)));
  const body: ModelMetricsResponse = {
    modelId: id,
    windowDays,
    requests: row?.requests ?? 0,
    errorRate: row?.requests ? row.errors / row.requests : null,
    p50TtftMs: round(row?.p50Ttft),
    p50LatencyMs: round(row?.p50Latency),
    avgTokensPerSecond: row?.tps == null ? null : Math.round(Number(row.tps) * 10) / 10,
  };
  res.json(body);
}));

modelsRouter.get(/^\/v1\/models\/(.+)$/, (req, res) => {
  const id = decodeURIComponent((req.params as Record<string, string>)[0]);
  const m = getCatalogModel(id);
  if (!m) return sendError(res, 404, `The model '${id}' does not exist.`);
  res.json(toEntry(m));
});
