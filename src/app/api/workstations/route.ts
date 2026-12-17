import { NextResponse } from "next/server";
import { getAllWorkstations, createWorkstation } from "@/lib/workstation/server-data";

export const runtime = "nodejs";

export async function GET() {
  const rows = await getAllWorkstations();
  return NextResponse.json({ workstations: rows });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { name?: string; description?: string };
  const name = String(body.name ?? "").trim();
  if (!name) return NextResponse.json({ error: "A workstation name is required." }, { status: 400 });
  const ws = await createWorkstation(name.slice(0, 160), String(body.description ?? "").slice(0, 800) || null);
  return NextResponse.json({ ok: true, workstation: ws }, { status: 201 });
}
