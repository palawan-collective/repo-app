import { NextResponse } from "next/server";
import { getAgentSettings, publicAgentSettings, saveAgentSettings } from "@/lib/agent/openrouter";

export const runtime = "nodejs";

export async function GET() {
  const settings = await getAgentSettings();
  return NextResponse.json({ settings: publicAgentSettings(settings) });
}

export async function PUT(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { baseUrl?: string; apiKey?: string; model?: string };
  await saveAgentSettings({
    baseUrl: typeof body.baseUrl === "string" ? body.baseUrl : undefined,
    apiKey: typeof body.apiKey === "string" ? body.apiKey : undefined,
    model: typeof body.model === "string" ? body.model : undefined,
  });
  const settings = await getAgentSettings();
  return NextResponse.json({ ok: true, settings: publicAgentSettings(settings) });
}
