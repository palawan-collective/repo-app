import { NextResponse } from "next/server";
import { testAgentModel } from "@/lib/agent/test-model";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { baseUrl?: string; apiKey?: string; model?: string };
  try {
    const result = await testAgentModel({
      baseUrl: typeof body.baseUrl === "string" ? body.baseUrl : undefined,
      apiKey: typeof body.apiKey === "string" ? body.apiKey : undefined,
      model: typeof body.model === "string" ? body.model : undefined,
    });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { ok: false, latencyMs: 0, model: typeof body.model === "string" ? body.model : "", reason: `Unexpected error: ${error instanceof Error ? error.message : "unknown"}`, free: false, status: null },
      { status: 500 },
    );
  }
}
