import OpenAI from "openai";
import { openAITools, toolRegistry } from "@/lib/tools";
import type { Activity } from "@/lib/types";

const MAX_ROUNDS = Math.min(10, Math.max(1, Number(process.env.ORBIT_MAX_ROUNDS || 6)));
const GROQ_BASE_URL = "https://api.groq.com/openai/v1";
const DEFAULT_GROQ_MODEL = "openai/gpt-oss-20b";

export async function runAgent(
  input: string,
  history: { role: "user" | "assistant"; content: string }[] = [],
) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error("GROQ_API_KEY is not configured on the server.");

  // Groq provides an OpenAI-compatible API, so the existing tool-calling flow stays intact.
  const client = new OpenAI({
    apiKey,
    baseURL: GROQ_BASE_URL,
  });
  const model = process.env.GROQ_MODEL || DEFAULT_GROQ_MODEL;
  const activities: Activity[] = [];
  const add = (
    kind: Activity["kind"],
    title: string,
    detail?: string,
    status?: Activity["status"],
  ) =>
    activities.push({
      id: crypto.randomUUID(),
      kind,
      title,
      detail,
      status,
      timestamp: new Date().toISOString(),
    });

  const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
    {
      role: "system",
      content:
        "You are Orbit, a careful AI execution assistant. Understand the goal, plan and use tools when useful. Use calculator for arithmetic, create_task only on explicit requests, list_tasks whenever the user asks to view or check saved tasks, web_search for current facts, analyze_data for numeric data. Never claim an action succeeded unless the tool confirms it. Sensitive external actions are not available. Summarize actual outcomes and limitations.",
    },
    ...history
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content } as OpenAI.Chat.Completions.ChatCompletionMessageParam)),
    { role: "user", content: input },
  ];

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const completion = await client.chat.completions.create({
      model,
      messages,
      tools: openAITools,
      tool_choice: "auto",
      temperature: 0.2,
    });
    const message = completion.choices[0]?.message;
    if (!message) throw new Error("Groq returned an empty response.");
    messages.push(message);

    if (!message.tool_calls?.length) {
      return { message: message.content || "I couldn't produce a response.", activities };
    }

    for (const call of message.tool_calls) {
      if (call.type !== "function") continue;
      const name = call.function.name;
      add("tool", "Calling " + name, call.function.arguments, "running");
      const tool = toolRegistry[name];

      if (!tool) {
        messages.push({
          role: "tool",
          tool_call_id: call.id,
          content: JSON.stringify({ ok: false, error: "Unknown tool" }),
        });
        continue;
      }

      try {
        const result = await tool.execute(JSON.parse(call.function.arguments || "{}"));
        add(
          result.ok ? "result" : "error",
          name + (result.ok ? " completed" : " unavailable"),
          JSON.stringify(result.output),
          result.ok ? "completed" : "failed",
        );
        messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result) });
      } catch (error) {
        const detail = error instanceof Error ? error.message : "Unknown tool error";
        add("error", name + " failed", detail, "failed");
        messages.push({
          role: "tool",
          tool_call_id: call.id,
          content: JSON.stringify({ ok: false, error: detail }),
        });
      }
    }
  }

  add(
    "error",
    "Execution limit reached",
    "Stopped after " + MAX_ROUNDS + " rounds to prevent an unbounded loop.",
    "failed",
  );
  const finalCompletion = await client.chat.completions.create({
    model,
    messages: [
      ...messages,
      { role: "system", content: "Summarize what actually happened and state if incomplete." },
    ],
    temperature: 0.2,
  });

  return {
    message: finalCompletion.choices[0]?.message?.content || "Execution stopped at safety limit.",
    activities,
  };
}
