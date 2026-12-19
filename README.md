# Orbit — Autonomous AI Agent

A Next.js app demonstrating an agent loop with OpenAI tool calling.

## What it does
- Takes an outcome-oriented instruction in a chat UI.
- Uses an LLM to plan and decide when to call tools.
- Runs a safe arithmetic calculator, reads the current Asia/Kolkata date/time, and creates a task list for the current browser session.
- Shows an execution trace for every tool call.
- Limits each run to six model/tool rounds and validates incoming messages.

## Run locally
1. Install Node.js 20+.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` and set `OPENAI_API_KEY`.
4. Run `npm run dev` and open http://localhost:3000.

## Deploy to Vercel
1. Import this GitHub repository in Vercel.
2. Add `OPENAI_API_KEY` and optionally `OPENAI_MODEL` in Vercel Project Settings → Environment Variables.
3. Deploy.

## Security and scope
- The OpenAI key is read only by the server route; never add it to a `NEXT_PUBLIC_` variable.
- The included tools are intentionally low-risk and local to the current session. They do not send emails, make purchases, modify external accounts, or persist tasks in a database.
- Add authentication, durable storage, per-user rate limiting, and approval gates before exposing this publicly to multiple users.
