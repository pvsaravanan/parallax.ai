# parallax.ai

> One platform. Every open-source model. Real community intelligence.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](#contributing)
[![API Status](https://img.shields.io/badge/API-OpenAI--compatible-orange)](#api-reference)

**parallax.ai** is a unified open-source AI model platform that brings together the world's leading open-source language models — Llama, Mistral, Qwen, DeepSeek, Gemma, and more — under a single, elegant interface. It is simultaneously a consumer product, a developer tool, and a community-driven research instrument.

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Architecture](#architecture)
- [Getting Started](#getting-started)
- [API Reference](#api-reference)
- [Module Structure](#module-structure)
- [Contributing](#contributing)
- [License](#license)

---

## Overview

The open-source AI ecosystem is rich but fragmented. Users and developers face compounding challenges: no single place to explore and compare models, no community-validated signal for which model suits a given task, and unnecessary overhead managing multiple API keys, SDKs, and rate limits across providers.

parallax.ai solves this with three core pillars:

| Pillar | Description |
|--------|-------------|
| **Chat** | Three distinct modes — Direct, Side-by-Side, and Battle — serving different user intentions |
| **API** | A single unified API key granting access to all hosted models, OpenAI-compatible |
| **Research** | Live benchmarks, model statistics, and a community-powered ELO leaderboard |

---

## Features

### Chat Modes

**Direct Chat** — The focused, single-model experience. Select any model from the full catalog and converse in a clean, distraction-free interface with streaming output, session history, system prompt support, and conversation export.

**Side-by-Side Chat** — Send the same prompt to two models simultaneously and watch responses stream in parallel. Built for developers evaluating models for a production use case and researchers comparing voice, depth, and accuracy.

**Battle Mode** *(Signature Feature)* — Two anonymous models respond to your prompts. Vote on which response you prefer. Model identities are revealed only after you vote, eliminating identity bias. Every completed battle contributes to the platform's live ELO leaderboard.

Vote options: `Model A is better` · `Model B is better` · `Tie` · `Both are bad`

---

### Unified API

A single API key. Every model. OpenAI-compatible.

```python
from openai import OpenAI

client = OpenAI(
    base_url="https://api.parallax.ai/v1",
    api_key="your-parallax-api-key"
)

response = client.chat.completions.create(
    model="meta/llama-3.3-70b-instruct",
    messages=[{"role": "user", "content": "Hello!"}]
)
```

Drop-in replacement for `openai` — change the `base_url` and `model` name. No new SDK required.

---

### Research & Leaderboard

- **ELO Leaderboard** — Continuously updated human-preference rankings driven by Battle votes. Filterable by category (Coding, Reasoning, Creative, Factual QA, Instruction Following) and time window (all-time, 30 days, 7 days).
- **Per-Model Statistics** — ELO by category, ELO history, win rate, live latency metrics (TTFT p50, tokens/sec over the last 7 days) and architecture details. Standard benchmark scores (MMLU, HumanEval, MATH, MT-Bench, GSM8K) are planned.
- **Version Tracking** — ELO is tracked per model version to capture regressions and improvements across releases.
- **Public Dataset** — Aggregated, anonymized battle results exported weekly as a public dataset for the research community.

---

## Architecture

<img width="17964" height="9198" alt="parallax ai technical architecture" src="https://github.com/user-attachments/assets/b7de6df5-ed06-4277-9933-0e537feeb035" />

<br>

The system is composed of four layers, with a dedicated analytics surface for the leaderboard pipeline:

**Client Layer** — The four frontend surfaces (Direct Chat, Side-by-Side Chat, Battle Mode, Developer Console) communicate exclusively through the API Gateway.

**API Gateway Layer** — Handles auth & API key validation, rate limiting, model routing, usage metering, and SSE streaming. This is the single choke point through which all client traffic passes.

**Core Services Layer** — The Battle Engine randomly pairs models and enforces server-side anonymity. The ELO Engine processes vote events and recalculates rankings. The Vote Service writes to an append-only event log. The Benchmark Service and Anonymization Service support the research and privacy surfaces respectively.

**Inference & Data Layer** — Model inference routes to Together AI, Groq, Fireworks AI, or self-hosted GPU infrastructure depending on model and load. Persistent state lives in PostgreSQL, including per-request latency metrics (`inference_metrics`).

**Leaderboard & Analytics Surface** — Decoupled from the request path. The Vote Event Log feeds an ELO Batch Job (runs every 5 minutes) that refits Bradley–Terry ratings for every category × time window and serves them from an in-memory snapshot (the leaderboard's materialized view). Category filters, confidence intervals, per-version ELO tracking, live latency stats, and the weekly public dataset export all derive from this pipeline. Anti-manipulation controls (rate limiting + session validation) are enforced at the vote ingestion boundary.

---

## Getting Started

### Prerequisites

- Node.js ≥ 20
- pnpm 10 (`corepack enable` picks up the pinned version)
- PostgreSQL ≥ 15 (or Docker, to use the bundled `docker-compose.yml`)

### Local Development

```bash
# Clone the repository
git clone https://github.com/pvsaravanan/parallax.ai.git
cd parallax.ai

# Install dependencies
pnpm install

# Start PostgreSQL (skip if you already run one)
docker compose up -d postgres

# Set up environment variables (each service reads its own .env)
cp apps/gateway/.env.example apps/gateway/.env
cp apps/battle/.env.example apps/battle/.env
# Optional: point the web app at non-default service URLs
cp apps/web/.env.example apps/web/.env.local
# Add provider API keys to apps/gateway/.env. Without them, development
# falls back to clearly labeled mock replies so every flow still works.

# Run database migrations, then seed models and mock votes
pnpm db:migrate
pnpm db:seed

# Start web, gateway and battle together
pnpm dev
```

| Service | URL |
|---------|-----|
| Web (Next.js) | `http://localhost:3000` |
| Gateway | `http://localhost:4000` |
| Battle engine | `http://localhost:4001` |

Run the tests with `pnpm test`, and `pnpm type-check` / `pnpm lint` before opening a PR. `pnpm --filter @parallax/battle export` writes the public dataset on demand (the battle engine also does it weekly).

After changing a schema in `apps/<service>/src/db/schema.ts`, generate a migration with `pnpm --filter @parallax/<service> exec drizzle-kit generate`. The two services share one database, and each records its migrations in its own table (`drizzle.__drizzle_migrations_gateway`, `drizzle.__drizzle_migrations_battle`).

### Environment Variables

| Variable | Used by | Description |
|----------|---------|-------------|
| `DATABASE_URL` | gateway, battle | PostgreSQL connection string |
| `JWT_SECRET` | gateway, battle | Signs session tokens; must be the same in both. 32+ characters in production |
| `INTERNAL_SERVICE_TOKEN` | gateway, battle | Shared secret the battle engine uses to call the gateway; must match |
| `TOGETHER_API_KEY` | gateway | Together AI API key for model inference |
| `GROQ_API_KEY` | gateway | Groq API key for model inference |
| `FIREWORKS_API_KEY` | gateway | Fireworks AI API key for model inference |
| `MOCK_INFERENCE` | gateway | `1` forces mock replies, `0` disables the fallback (always off in production) |
| `GATEWAY_URL` | battle | Gateway base URL (default `http://localhost:4000`) |
| `ENCRYPTION_KEY` | battle | Key for voter pseudonyms in the public dataset |
| `ELO_INTERVAL_MS` | battle | ELO batch job interval (default 5 minutes) |
| `EXPORT_DIR` | battle | Where weekly dataset exports are written (default `exports`) |
| `WEB_ORIGIN` | gateway, battle | Allowed CORS origins, comma-separated (default `http://localhost:3000`) |
| `PORT` | gateway, battle | Listen port (defaults: 4000, 4001) |
| `NEXT_PUBLIC_GATEWAY_URL` / `NEXT_PUBLIC_BATTLE_URL` | web | Service URLs for the browser (defaults: ports 4000, 4001) |

See `apps/gateway/.env.example`, `apps/battle/.env.example` and `apps/web/.env.example`.

---

## API Reference

The parallax.ai API is fully OpenAI-compatible. Existing integrations can be migrated by changing two lines.

### Authentication

All API requests require a `Bearer` token in the `Authorization` header:

```
Authorization: Bearer prlx_your_api_key_here
```

### Chat Completions

```
POST https://api.parallax.ai/v1/chat/completions
```

```json
{
  "model": "meta/llama-3.3-70b-instruct",
  "messages": [
    { "role": "system", "content": "You are a helpful assistant." },
    { "role": "user", "content": "Explain the difference between RAG and fine-tuning." }
  ],
  "stream": true
}
```

### Supported Models

Models are specified in the format `{provider}/{model-name}`. The full catalog is available at `GET /v1/models`.

The catalog lives in `packages/shared/src/catalog.ts`: 15 live models across the Llama, Mistral, Qwen, DeepSeek and Gemma families, plus 5 retired versions. Each entry lists provider routes in order of preference: the gateway uses the first provider whose API key is set and falls back to the next if a provider fails before sending any output.

Routes were checked against the providers' public model and deprecation pages on 2026-12-29. Every live model is served by Fireworks AI, so `FIREWORKS_API_KEY` alone enables the whole catalog; Groq is a secondary route for Llama 3.3 70B and Llama 3.1 8B (enterprise tiers only since August 2026). Together AI has since removed the catalog's models, so it currently has no routes. Models no provider serves are marked `retired`: they keep their leaderboard history (ELO is per version), are left out of `GET /v1/models` (add `?include_retired=1` to see them), return `410 Gone` from completions, and are never paired in battles.

Examples:
- `meta/llama-3.3-70b-instruct`
- `mistralai/mixtral-8x7b-instruct`
- `qwen/qwen2.5-72b-instruct`
- `deepseek-ai/deepseek-r1-distill-llama-70b`
- `google/gemma-2-27b-it`

### Endpoints

**Gateway** (`:4000`)

| Method & path | Auth | Description |
|---------------|------|-------------|
| `POST /v1/chat/completions` | API key or session | OpenAI-compatible completions, streaming (SSE) or not |
| `GET /v1/models` | — | Model catalog with parallax metadata (`available: false` means no provider key) |
| `GET /v1/models/{id}/metrics` | — | Live latency over the last 7 days |
| `POST /v1/auth/signup`, `/login`, `/guest` | — | Returns a session token |
| `GET /v1/auth/me` | session | Current user |
| `GET /v1/keys`, `POST /v1/keys`, `DELETE /v1/keys/{id}` | signed-in session | Manage API keys (the full key is returned once, on creation) |
| `GET /v1/usage` | signed-in session | Token usage this month across your keys |

Requests are rate limited per key (or per user) by tier, and API keys have a monthly token quota (`packages/shared/src/constants.ts`). Errors use the OpenAI error shape.

**Battle engine** (`:4001`)

| Method & path | Auth | Description |
|---------------|------|-------------|
| `POST /v1/battle/start` | session (guest ok) | Pairs two anonymous models; optional `category` |
| `POST /v1/battle/{id}/turn` | session | Streams side `A` or `B` as SSE of `{ "content" }` deltas (no model metadata) |
| `POST /v1/battle/{id}/vote` | session | `A`, `B`, `TIE` or `BOTH_BAD`; returns the reveal |
| `GET /v1/battle/{id}` | session | Status; identities only after the vote |
| `GET /v1/leaderboard?category=&window=all\|30d\|7d` | — | Ratings with 95% CIs, W/L/T and 7-day trend |
| `GET /v1/stats/{id}` | — | Per-model ELO, rank, category breakdown, history |
| `GET /v1/export/latest`, `/v1/export/files/{file}` | — | Weekly public dataset (CSV) |

Vote integrity: a vote needs at least one completed turn from both sides, must come at least 2 seconds after the last response, is limited to one per battle and 30 per user per hour, and battles are capped at 60 per user per hour (`apps/battle/src/services/integrity.ts`, tested in `apps/battle/test`).

---

## Module Structure

A pnpm workspace:

```
apps/
├── web/                      # Next.js 14 frontend (chat modes, leaderboard, developer console)
│   ├── app/(app)/            # Routes with the sidebar: /chat/{battle,compare,direct}, /leaderboard, /models/{id}, /console/*
│   ├── app/(auth)/           # /login, /signup, /reset-password
│   ├── components/           # chat/, battle/, leaderboard/, console/, auth/, ui/
│   ├── hooks/                # useAuth, useChat (streaming, history, voting for all three modes)
│   └── lib/                  # API + SSE client, auth store, conversation history (localStorage)
├── gateway/                  # Express API gateway (:4000): auth, rate limiting, routing, metering
│   ├── src/providers/        # Together, Groq, Fireworks
│   ├── src/routes/           # /v1/chat/completions, /v1/models, /v1/usage
│   ├── src/db/               # Drizzle schema (users, api_keys, usage_logs, inference_metrics) and migrate script
│   ├── test/                 # Session token and password tests
│   └── drizzle/              # Generated SQL migrations
└── battle/                   # Express battle engine (:4001): pairing, votes, ELO, leaderboard
    ├── src/services/         # elo (Bradley–Terry), leaderboard batch job, pairing, integrity, anonymizer, export
    ├── src/routes/           # /v1/battle/*, /v1/leaderboard, /v1/stats/:modelId
    ├── src/db/               # Drizzle schema (models, battle_sessions, votes, elo_history), migrate and seed
    ├── test/                 # ELO, pairing and vote-integrity tests
    └── drizzle/              # Generated SQL migrations
packages/
└── shared/                   # Model catalog, API types, constants; ./server: JWT + password helpers (@parallax/shared)
```

---

## Contributing

Contributions are welcome. Open an issue to discuss larger changes before submitting a pull request.

### Development Principles

- **Module isolation** — each module has clearly defined dependencies (see architecture above). Avoid cross-module imports outside the defined dependency chain.
- **Anti-manipulation first** — any changes to the vote or ELO pipeline must include tests for the rate limiting, minimum-turn, and anomaly detection invariants. ELO integrity is the leaderboard's core value proposition.
- **Version-aware ELO** — ELO scores are always tracked per model version, never aggregated across versions. Do not conflate model releases.
- **OpenAI compatibility** — the `/v1/chat/completions` endpoint must remain a drop-in replacement. Breaking changes require a major version bump and a migration guide.

### Reporting Issues

Please use [GitHub Issues](https://github.com/pvsaravanan/parallax.ai/issues) for bug reports and feature requests. Please report security vulnerabilities privately to the maintainers rather than in a public issue.

---

## License

parallax.ai is released under the [MIT License](LICENSE).

---

<p align="center">
  Built by <strong>Saravanan P V · Musfira Mahjabeen · Oswald Shilo</strong>
</p>
