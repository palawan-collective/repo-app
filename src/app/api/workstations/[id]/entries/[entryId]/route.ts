import { NextResponse } from "next/server";
import { deleteEntry } from "@/lib/workstation/server-data";

export const runtime = "nodejs";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string; entryId: string }> }) {
  const { id, entryId } = await params;
  await deleteEntry(id, entryId);
  return NextResponse.json({ ok: true });
}
