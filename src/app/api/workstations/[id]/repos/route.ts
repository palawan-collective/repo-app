import { NextResponse } from "next/server";
import { addScanToWorkstation } from "@/lib/workstation/server-data";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as { scanId?: string; role?: string };
  if (!body.scanId) return NextResponse.json({ error: "scanId is required." }, { status: 400 });
  await addScanToWorkstation(id, body.scanId, body.role ?? "source");
  return NextResponse.json({ ok: true }, { status: 201 });
}
