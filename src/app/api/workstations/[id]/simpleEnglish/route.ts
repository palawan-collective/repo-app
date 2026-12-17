import { NextResponse } from "next/server";
import { getWorkstation } from "@/lib/workstation/server-data";
import { buildWorkstationBrief } from "@/lib/workstation/merge";
import { generateSimpleEnglish, type WorkstationSynthesis } from "@/lib/workstation/synthesis";
import { db } from "@/db";
import { workstations } from "@/db/schema";
import { eq } from "drizzle-orm";

export const runtime = "nodejs";
export const maxDuration = 180;

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getWorkstation(id);
  if (!data) return NextResponse.json({ error: "Workstation not found." }, { status: 404 });
  const synthesis = data.workstation.synthesis as WorkstationSynthesis | null;
  if (!synthesis) return NextResponse.json({ error: "Run a synthesis first." }, { status: 409 });

  const scans = data.repos.map((r) => r.scan);
  const roles: Record<string, string> = Object.fromEntries(data.repos.map((r) => [r.scan.fullName ?? r.scan.url, r.role]));
  const brief = buildWorkstationBrief({
    workstationName: data.workstation.name,
    description: data.workstation.description,
    scans,
    roles,
  });

  let generated: { text: string; source: "agent" | "deterministic"; model: string | null };
  let fallbackError: string | null = null;
  try {
    generated = await generateSimpleEnglish({ workstationName: data.workstation.name, synthesis, brief });
  } catch (err) {
    const { deterministicSimpleEnglish } = await import("@/lib/workstation/synthesis");
    generated = { text: deterministicSimpleEnglish(synthesis), source: "deterministic", model: null };
    fallbackError = err instanceof Error ? err.message : "unknown error";
  }

  // persist
  const updated = await db
    .update(workstations)
    .set({
      synthesis: { ...synthesis, simpleEnglish: generated.text, simpleEnglishAt: new Date().toISOString(), simpleEnglishModel: generated.model },
      updatedAt: new Date(),
    })
    .where(eq(workstations.id, id))
    .returning();

  const final = (updated[0]?.synthesis ?? synthesis) as WorkstationSynthesis;
  return NextResponse.json({ ok: true, synthesis: final, source: generated.source, error: fallbackError });
}
