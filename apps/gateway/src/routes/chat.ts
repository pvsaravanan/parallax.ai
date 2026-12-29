import { randomUUID } from "node:crypto";
import { Router, type Request, type Response } from "express";
import type { ChatCompletionRequest, ChatMessage } from "@parallax/shared";
import { db } from "../db/index.js";
import { inferenceMetrics } from "../db/schema.js";
import { asyncHandler, sendError } from "../http.js";
import { requireAuth } from "../middleware/auth.js";
import { enforceTokenQuota, tierRateLimit } from "../middleware/rateLimit.js";
import { ProviderError, routeCompletion } from "../providers/index.js";

export const chatRouter = Router();

const MAX_MESSAGES = 200;
const MAX_CHARS = 200_000;

/** Rough token estimate (~4 chars/token) for providers that do not report usage. */
const estimateTokens = (text: string) => Math.max(1, Math.ceil(text.length / 4));

function validate(body: any): { ok: true; value: ChatCompletionRequest } | { ok: false; message: string } {
  if (!body || typeof body !== "object") return { ok: false, message: "Request body must be a JSON object." };
  if (typeof body.model !== "string" || !body.model) return { ok: false, message: "`model` is required." };
  if (!Array.isArray(body.messages) || body.messages.length === 0) return { ok: false, message: "`messages` must be a non-empty array." };
  if (body.messages.length > MAX_MESSAGES) return { ok: false, message: `At most ${MAX_MESSAGES} messages are allowed.` };
  let chars = 0;
  const messages: ChatMessage[] = [];
  for (const m of body.messages) {
    if (!m || !["system", "user", "assistant"].includes(m.role) || typeof m.content !== "string") {
      return { ok: false, message: "Each message needs a `role` (system, user or assistant) and string `content`." };
    }
    chars += m.content.length;
    messages.push({ role: m.role, content: m.content });
  }
  if (chars > MAX_CHARS) return { ok: false, message: `Messages exceed ${MAX_CHARS.toLocaleString()} characters.` };
  const num = (v: unknown, min: number, max: number) => (typeof v === "number" && v >= min && v <= max ? v : undefined);
  return {
    ok: true,
    value: {
      model: body.model,
      messages,
      stream: body.stream === true,
      temperature: num(body.temperature, 0, 2),
      top_p: num(body.top_p, 0, 1),
      max_tokens: num(body.max_tokens, 1, 32_768),
      stop: typeof body.stop === "string" || Array.isArray(body.stop) ? body.stop : undefined,
    },
  };
}

function sourceOf(req: Request): "api" | "web" | "battle" {
  if (req.auth?.kind === "internal") return "battle";
  return req.auth?.kind === "key" ? "api" : "web";
}

chatRouter.post(
  "/v1/chat/completions",
  requireAuth,
  tierRateLimit,
  enforceTokenQuota,
  asyncHandler(async (req: Request, res: Response) => {
    const parsed = validate(req.body);
    if (!parsed.ok) return sendError(res, 400, parsed.message);
    const body = parsed.value;

    const controller = new AbortController();
    res.on("close", () => {
      if (!res.writableEnded) controller.abort();
    });

    const started = Date.now();
    const id = `chatcmpl-${randomUUID()}`;
    const created = Math.floor(started / 1000);
    const promptTokensEstimate = estimateTokens(body.messages.map((m) => m.content).join("\n"));

    let routed;
    try {
      routed = await routeCompletion(body, controller.signal);
    } catch (err) {
      if (err instanceof ProviderError) return sendError(res, err.status, err.message);
      throw err;
    }

    let content = "";
    let finishReason = "stop";
    let usage: { promptTokens: number; completionTokens: number } | null = null;
    let ttftMs: number | null = null;
    let ok = true;

    const chunk = (delta: Record<string, unknown>, finish: string | null = null) => ({
      id,
      object: "chat.completion.chunk",
      created,
      model: body.model,
      choices: [{ index: 0, delta, finish_reason: finish }],
    });

    if (body.stream) {
      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");
      res.setHeader("X-Parallax-Provider", routed.provider);
      res.flushHeaders();
      res.write(`data: ${JSON.stringify(chunk({ role: "assistant", content: "" }))}\n\n`);
    }

    try {
      for await (const ev of routed.events) {
        if (ev.type === "delta") {
          if (ttftMs === null) ttftMs = Date.now() - started;
          content += ev.content;
          if (body.stream) res.write(`data: ${JSON.stringify(chunk({ content: ev.content }))}\n\n`);
        } else if (ev.type === "finish") {
          finishReason = ev.reason;
        } else if (ev.type === "usage") {
          usage = { promptTokens: ev.promptTokens, completionTokens: ev.completionTokens };
        }
      }
    } catch (err) {
      ok = false;
      if (controller.signal.aborted) {
        // Client went away: nothing to send.
      } else if (!body.stream) {
        const status = err instanceof ProviderError ? err.status : 502;
        sendError(res, status, `Upstream stream failed: ${(err as Error).message}`);
      } else {
        res.write(`data: ${JSON.stringify({ error: { message: "Upstream stream failed", type: "server_error" } })}\n\n`);
      }
    }

    const promptTokens = usage?.promptTokens || promptTokensEstimate;
    const completionTokens = usage?.completionTokens || (content ? estimateTokens(content) : 0);
    const latencyMs = Date.now() - started;

    // Read by the metering middleware when the response finishes.
    req.modelId = body.model;
    req.promptTokens = promptTokens;
    req.completionTokens = completionTokens;

    db.insert(inferenceMetrics)
      .values({ modelId: body.model, provider: routed.provider, source: sourceOf(req), ttftMs, latencyMs, completionTokens, ok })
      .catch((e) => console.error("inference_metrics insert failed:", e));

    if (res.writableEnded || controller.signal.aborted) return;

    const usageBody = { prompt_tokens: promptTokens, completion_tokens: completionTokens, total_tokens: promptTokens + completionTokens };
    if (body.stream) {
      if (ok) {
        res.write(`data: ${JSON.stringify(chunk({}, finishReason))}\n\n`);
        res.write(`data: ${JSON.stringify({ ...chunk({}), choices: [], usage: usageBody })}\n\n`);
      }
      res.write("data: [DONE]\n\n");
      return res.end();
    }

    res.setHeader("X-Parallax-Provider", routed.provider);
    res.json({
      id,
      object: "chat.completion",
      created,
      model: body.model,
      choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: finishReason }],
      usage: usageBody,
    });
  }),
);
