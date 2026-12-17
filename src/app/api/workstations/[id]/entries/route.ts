import { NextResponse } from "next/server";
import { addEntry } from "@/lib/workstation/server-data";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as {
    kind?: "note" | "image";
    body?: string;
    caption?: string;
    imageDataUrl?: string;
    author?: string;
  };
  const kind = body.kind === "image" ? "image" : "note";
  const author = String(body.author ?? "MerQato team").slice(0, 80);
  const entry = await addEntry(id, {
    kind,
    body: typeof body.body === "string" ? body.body.slice(0, 4000) : null,
    caption: typeof body.caption === "string" ? body.caption.slice(0, 400) : null,
    imageDataUrl: typeof body.imageDataUrl === "string" && body.imageDataUrl.startsWith("data:image/") ? body.imageDataUrl.slice(0, 2_000_000) : null,
    author,
  });
  return NextResponse.json({ ok: true, entry }, { status: 201 });
}
