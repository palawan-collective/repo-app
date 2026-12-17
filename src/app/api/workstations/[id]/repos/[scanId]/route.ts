import { NextResponse } from "next/server";
import { removeScanFromWorkstation, setScanRole } from "@/lib/workstation/server-data";

export const runtime = "nodejs";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string; scanId: string }> }) {
  const { id, scanId } = await params;
  await removeScanFromWorkstation(id, scanId);
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string; scanId: string }> }) {
  const { id, scanId } = await params;
  const body = (await req.json().catch(() => ({}))) as { role?: string };
  await setScanRole(id, scanId, body.role ?? "source");
  return NextResponse.json({ ok: true });
}
