import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { runAgent } from "@/lib/agent";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const schema = z.object({
  message: z.string().trim().min(1).max(5000),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(5000),
      }),
    )
    .max(8)
    .optional(),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";

  if (!rateLimit(ip)) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please wait a minute." },
      { status: 429 },
    );
  }

  if (!process.env.GROQ_API_KEY) {
    return NextResponse.json(
      { error: "GROQ_API_KEY is not configured on the server. Add it in Vercel project environment variables." },
      { status: 503 },
    );
  }

  try {
    const body = schema.parse(await req.json());
    return NextResponse.json(await runAgent(body.message, body.history || []));
  } catch (error) {
    const message =
      error instanceof z.ZodError
        ? "Invalid request."
        : error instanceof Error
          ? error.message
          : "Unexpected server error.";

    return NextResponse.json(
      { error: message },
      { status: error instanceof z.ZodError ? 400 : 500 },
    );
  }
}
