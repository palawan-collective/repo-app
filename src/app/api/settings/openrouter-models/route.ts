import { NextResponse } from "next/server";
import { listOpenRouterModels } from "@/lib/agent/openrouter";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET() {
  try {
    const models = await listOpenRouterModels();
    const free = models.filter((m) => m.free);
    return NextResponse.json({ models, freeCount: free.length });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load OpenRouter models.";
    return NextResponse.json({ error: message, models: [], freeCount: 0 }, { status: 502 });
  }
}
