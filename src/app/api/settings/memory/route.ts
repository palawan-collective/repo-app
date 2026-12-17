import { NextResponse } from "next/server";
import { getAgentMemory, saveAgentMemory, resetAgentMemory } from "@/lib/agent/memory";

export const runtime = "nodejs";

export async function GET() {
  const data = await getAgentMemory();
  return NextResponse.json({ text: data.text, isDefault: data.source !== "db", source: data.source });
}

export async function PUT(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { text?: string };
  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text) return NextResponse.json({ error: "Memory text is required." }, { status: 400 });
  await saveAgentMemory(text);
  return NextResponse.json({ ok: true, text: (await getAgentMemory()).text, source: (await getAgentMemory()).source });
}

export async function POST() {
  // reset to file/default
  await resetAgentMemory();
  return NextResponse.json({ ok: true, text: (await getAgentMemory()).text, source: (await getAgentMemory()).source });
}
