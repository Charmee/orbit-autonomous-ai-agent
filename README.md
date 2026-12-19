# Orbit — Your Personal AI Execution Assistant

Orbit is a Next.js 15 / React 19 application demonstrating an LLM-powered agent loop. It accepts a natural-language goal, selects tools through OpenAI function calling, executes validated server-side tools, and continues until it can respond or reaches a safety limit.

## Features

- OpenAI tool calling and a bounded multi-round agent loop.
- Safe arithmetic calculator (no eval or generated-code execution).
- Current date/time tool (UTC).
- Task creation stored in PostgreSQL through `@vercel/postgres`.
- Current web search through Tavily.
- Numeric data analysis (sum, average, min, max, count).
- Execution trace in the UI with expandable tool inputs/results.
- Server-side API key handling, Zod request validation, bounded conversation history, and basic per-instance rate limiting.
- Responsive dashboard and light/dark theme toggle.

## Architecture

```text
Browser → Next.js API route → validation/rate limit → Agent controller
                                                   ├─ OpenAI Chat Completions + function calling
                                                   ├─ Tool registry
                                                   ├─ Validated deterministic tool execution
                                                   └─ Execution trace → browser
```

The model can select only registered tools. The server validates arguments and executes the corresponding functions; the model cannot execute arbitrary code.

## Requirements

- Node.js 20.9+
- OpenAI API key
- Optional: Vercel Postgres-compatible database
- Optional: Tavily API key for web search

## Local setup

1. Install dependencies: `npm install`.
2. Copy `.env.example` to `.env.local` and set `OPENAI_API_KEY`. Optionally set `TAVILY_API_KEY` and `POSTGRES_URL`.
3. If using task persistence, execute `db/schema.sql` against the configured PostgreSQL database.
4. Run `npm run dev` and open http://localhost:3000.

Without `POSTGRES_URL`, chat and non-database tools still work, but task creation reports that storage is not configured. Without `TAVILY_API_KEY`, web search reports that it is not configured.

## Deploy to Vercel

1. Import this GitHub repository into Vercel.
2. Add `OPENAI_API_KEY`, `OPENAI_MODEL`, and any optional provider/database variables in Project Settings → Environment Variables.
3. Provision a Vercel Postgres-compatible database and run `db/schema.sql` if task persistence is required.
4. Deploy.

Never commit `.env.local` or expose provider keys in browser code.

## Production hardening

This is a functional starter/demo, not a fully audited production service. Before serving multiple real users:

- Add authentication, authorization, per-user task ownership, and tenant isolation.
- Replace the in-memory rate limiter with shared Redis/Upstash rate limiting; it resets on serverless cold starts and is per instance.
- Add request timeouts, tool-specific quotas, observability, and structured audit logs.
- Add idempotency for future write tools.
- Implement explicit approval UI and server-side approval tokens before adding sensitive tools such as email, payments, deletion, or account updates. Those tools are not registered in this starter.
- Add tests, CI, migrations, abuse monitoring, and privacy/retention controls.

## Project structure

```text
src/app/api/agent/route.ts   Agent API endpoint
src/app/api/tasks/route.ts   Task listing endpoint
src/app/page.tsx             Dashboard UI
src/lib/agent.ts             Agent loop
src/lib/tools.ts             Tool registry and implementations
src/lib/rate-limit.ts        Basic in-memory limiter
db/schema.sql                PostgreSQL schema
.env.example                 Environment template
```

## License

No license has been specified yet. Add a LICENSE file before permitting reuse by others.
