import { NextResponse } from "next/server";
import { getWorkstation, updateWorkstation, deleteWorkstation } from "@/lib/workstation/server-data";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ws = await getWorkstation(id);
  if (!ws) return NextResponse.json({ error: "Workstation not found." }, { status: 404 });
  return NextResponse.json({ workstation: ws.workstation, repos: ws.repos, entries: ws.entries });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as { name?: string; description?: string | null; goal?: string | null };
  const patch: { name?: string; description?: string | null; goal?: string | null } = {};
  if (typeof body.name === "string") patch.name = body.name.trim().slice(0, 160);
  if (typeof body.description === "string" || body.description === null) patch.description = String(body.description ?? "").slice(0, 800) || null;
  if (typeof body.goal === "string" || body.goal === null) patch.goal = String(body.goal ?? "").slice(0, 800) || null;
  if (!patch.name && !("description" in patch) && !("goal" in patch)) return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
  const ws = await updateWorkstation(id, patch);
  return NextResponse.json({ ok: true, workstation: ws });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await deleteWorkstation(id);
  return NextResponse.json({ ok: true });
}
