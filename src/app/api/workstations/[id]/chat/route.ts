import { NextResponse } from "next/server";
import { getWorkstation } from "@/lib/workstation/server-data";
import { buildWorkstationBrief } from "@/lib/workstation/merge";
import { askAgent, addChatMessage, getChatMessages, type ChatImage } from "@/lib/workstation/chat";
import type { WorkstationSynthesis } from "@/lib/workstation/synthesis";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const messages = await getChatMessages(id);
  return NextResponse.json({ messages });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as {
    message?: string;
    images?: Array<{ dataUrl?: string; caption?: string }>;
  };
  const message = String(body.message ?? "").trim();
  if (!message) return NextResponse.json({ error: "Type a message to send." }, { status: 400 });

  const data = await getWorkstation(id);
  if (!data) return NextResponse.json({ error: "Workstation not found." }, { status: 404 });

  const images: ChatImage[] = (Array.isArray(body.images) ? body.images : [])
    .filter((i) => typeof i?.dataUrl === "string" && i.dataUrl.startsWith("data:image/"))
    .slice(0, 6)
    .map((i) => ({ dataUrl: i.dataUrl!.slice(0, 2_400_000), caption: typeof i.caption === "string" ? i.caption.slice(0, 400) : undefined }));

  // Persist the user message (with images) first.
  await addChatMessage(id, { role: "user", content: message, images });

  const roles: Record<string, string> = Object.fromEntries(data.repos.map((r) => [r.scan.fullName ?? r.scan.url, r.role]));
  const brief = data.repos.length > 0 ? buildWorkstationBrief({ workstationName: data.workstation.name, description: data.workstation.description, scans: data.repos.map((r) => r.scan), roles }) : null;

  const result = await askAgent(id, {
    message,
    images,
    ctx: {
      workstationName: data.workstation.name,
      goal: data.workstation.goal ?? null,
      description: data.workstation.description,
      synthesis: data.workstation.synthesis ?? null,
      brief,
    },
  });

  await addChatMessage(id, { role: "assistant", content: result.reply, images: [] });

  return NextResponse.json({ result, ok: result.ok });
}
