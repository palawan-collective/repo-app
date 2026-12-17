import { NextResponse } from "next/server";
import { db } from "@/db";
import { workstations } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getWorkstation } from "@/lib/workstation/server-data";
import { buildWorkstationBrief } from "@/lib/workstation/merge";
import { synthesizeWithAgent, deterministicSynthesis } from "@/lib/workstation/synthesis";

export const runtime = "nodejs";
export const maxDuration = 180;

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getWorkstation(id);
  if (!data) return NextResponse.json({ error: "Workstation not found." }, { status: 404 });
  if (data.repos.length < 2) {
    return NextResponse.json({ error: "Add at least two repositories before synthesizing." }, { status: 400 });
  }

  const scans = data.repos.map((r) => r.scan);
  const roles: Record<string, string> = Object.fromEntries(data.repos.map((r) => [r.scan.fullName ?? r.scan.url, r.role]));
  const brief = buildWorkstationBrief({
    workstationName: data.workstation.name,
    description: data.workstation.description,
    scans,
    roles,
  });

  let synthesis;
  try {
    synthesis = await synthesizeWithAgent({ workstationName: data.workstation.name, description: data.workstation.description, scans, brief });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Synthesis failed.";
    // Fall back to the deterministic synthesis so the workstation still gets a useful output.
    synthesis = { ...deterministicSynthesis(scans, brief), source: "deterministic", model: null, generatedAt: new Date().toISOString() };
    await db
      .update(workstations)
      .set({ synthesis: synthesis as unknown as Record<string, unknown>, synthesisAt: new Date(), synthesisModel: null, updatedAt: new Date() })
      .where(eq(workstations.id, id));
    return NextResponse.json({ ok: true, fallback: true, error: message, synthesis });
  }

  await db
    .update(workstations)
    .set({ synthesis: synthesis as unknown as Record<string, unknown>, synthesisAt: new Date(), synthesisModel: synthesis.model, updatedAt: new Date() })
    .where(eq(workstations.id, id));

  return NextResponse.json({ ok: true, synthesis });
}
