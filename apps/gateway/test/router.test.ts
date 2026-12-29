import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MODEL_CATALOG, getCatalogModel } from "@parallax/shared";
import { ProviderError, routeCompletion, type StreamEvent } from "../src/providers/index.js";

const sse = (...chunks: unknown[]) =>
  new Response(chunks.map((c) => `data: ${typeof c === "string" ? c : JSON.stringify(c)}\n\n`).join(""), {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });

const delta = (content: string) => ({ choices: [{ index: 0, delta: { content }, finish_reason: null }] });

async function collect(events: AsyncGenerator<StreamEvent>) {
  const out: StreamEvent[] = [];
  for await (const e of events) out.push(e);
  return out;
}

const req = (model: string) => ({ model, messages: [{ role: "user" as const, content: "hi" }] });

describe("catalog", () => {
  it("has unique ids in {provider}/{model} form", () => {
    const ids = MODEL_CATALOG.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+\/[a-z0-9.-]+$/);
  });

  it("routes every active model and no retired one", () => {
    for (const m of MODEL_CATALOG) {
      if (m.retired) expect(m.routes).toHaveLength(0);
      else expect(m.routes.length, m.id).toBeGreaterThan(0);
    }
  });

  it("covers all five families with live models", () => {
    const families = new Set(MODEL_CATALOG.filter((m) => !m.retired).map((m) => m.family));
    expect([...families].sort()).toEqual(["deepseek", "gemma", "llama", "mistral", "qwen"]);
  });
});

describe("routeCompletion", () => {
  const env = { ...process.env };
  beforeEach(() => {
    delete process.env.TOGETHER_API_KEY;
    delete process.env.GROQ_API_KEY;
    delete process.env.FIREWORKS_API_KEY;
    delete process.env.MOCK_INFERENCE;
  });
  afterEach(() => {
    process.env = { ...env };
    vi.unstubAllGlobals();
  });

  it("rejects unknown models with 404", async () => {
    await expect(routeCompletion(req("nope/nope"), new AbortController().signal)).rejects.toMatchObject({ status: 404 });
  });

  it("rejects retired models with 410, even in development", async () => {
    const retired = MODEL_CATALOG.find((m) => m.retired)!;
    await expect(routeCompletion(req(retired.id), new AbortController().signal)).rejects.toMatchObject({ status: 410 });
  });

  it("uses mock output in development when no provider key is set", async () => {
    const r = await routeCompletion(req("meta/llama-3.3-70b-instruct"), new AbortController().signal);
    expect(r.provider).toBe("mock");
  });

  it("sends the upstream id with the provider key, and parses deltas, finish and usage", async () => {
    process.env.FIREWORKS_API_KEY = "fw-test";
    const fetchMock = vi.fn(async () =>
      sse(delta("Hel"), delta("lo"), { choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }, { choices: [], usage: { prompt_tokens: 3, completion_tokens: 2 } }, "[DONE]"),
    );
    vi.stubGlobal("fetch", fetchMock);
    const r = await routeCompletion(req("google/gemma-3-27b-it"), new AbortController().signal);
    expect(r.provider).toBe("fireworks");
    const events = await collect(r.events);
    expect(events).toEqual([
      { type: "delta", content: "Hel" },
      { type: "delta", content: "lo" },
      { type: "finish", reason: "stop" },
      { type: "usage", promptTokens: 3, completionTokens: 2 },
    ]);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.fireworks.ai/inference/v1/chat/completions");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer fw-test");
    expect(JSON.parse(init.body as string).model).toBe(getCatalogModel("google/gemma-3-27b-it")!.routes[0].upstreamId);
  });

  it("falls back to the next provider when the first fails before any output", async () => {
    process.env.FIREWORKS_API_KEY = "fw-test";
    process.env.GROQ_API_KEY = "groq-test";
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("overloaded", { status: 503 }))
      .mockResolvedValueOnce(sse(delta("ok"), { x_groq: { usage: { prompt_tokens: 1, completion_tokens: 1 } }, choices: [] }, "[DONE]"));
    vi.stubGlobal("fetch", fetchMock);
    const r = await routeCompletion(req("meta/llama-3.3-70b-instruct"), new AbortController().signal);
    expect(r.provider).toBe("groq");
    const events = await collect(r.events);
    expect(events).toContainEqual({ type: "delta", content: "ok" });
    expect(events).toContainEqual({ type: "usage", promptTokens: 1, completionTokens: 1 });
  });

  it("does not fall back on a non-retryable error such as a bad key", async () => {
    process.env.FIREWORKS_API_KEY = "fw-bad";
    process.env.GROQ_API_KEY = "groq-test";
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response("unauthorized", { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);
    const err = await routeCompletion(req("meta/llama-3.3-70b-instruct"), new AbortController().signal).catch((e) => e);
    expect(err).toBeInstanceOf(ProviderError);
    expect(err.status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("never serves mock output in production", async () => {
    process.env.NODE_ENV = "production";
    await expect(routeCompletion(req("meta/llama-3.3-70b-instruct"), new AbortController().signal)).rejects.toMatchObject({ status: 503 });
  });
});

describe("self-hosted route", () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
    vi.unstubAllGlobals();
  });

  it("routes only the configured catalog model to the local server", async () => {
    delete process.env.FIREWORKS_API_KEY;
    delete process.env.GROQ_API_KEY;
    process.env.LOCAL_OPENAI_BASE_URL = "http://127.0.0.1:8080/v1/";
    process.env.LOCAL_MODEL_ID = "meta/llama-3.2-3b-instruct";
    const fetchMock = vi.fn(async () => sse(delta("hi"), "[DONE]"));
    vi.stubGlobal("fetch", fetchMock);
    const r = await routeCompletion(req("meta/llama-3.2-3b-instruct"), new AbortController().signal);
    expect(r.provider).toBe("local");
    await collect(r.events);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://127.0.0.1:8080/v1/chat/completions");
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
    // Another model is not sent to the local server.
    const other = await routeCompletion(req("google/gemma-3-27b-it"), new AbortController().signal);
    expect(other.provider).toBe("mock");
  });
});
