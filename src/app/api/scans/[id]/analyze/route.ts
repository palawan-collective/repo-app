import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { scans } from "@/db/schema";
import { getScanById } from "@/lib/server-data";
import { buildEvidenceBundle, getAgentSettings, runAgentEnrichment } from "@/lib/agent/openrouter";

export const runtime = "nodejs";
export const maxDuration = 180;

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const scan = await getScanById(id);
  if (!scan) return NextResponse.json({ error: "Scan not found." }, { status: 404 });
  if (scan.status !== "ready" || !scan.analysis) {
    return NextResponse.json({ error: "The report is not ready for agent enrichment yet." }, { status: 409 });
  }

  const settings = await getAgentSettings();
  if (!settings.apiKey) {
    return NextResponse.json(
      { error: "No OpenRouter API key is configured. The rules-based report is already complete — add a key in Settings to enable agent enrichment.", code: "no_key" },
      { status: 400 },
    );
  }
  if (!settings.model) {
    return NextResponse.json({ error: "Choose an OpenRouter model (free models are available) in Settings first.", code: "no_model" }, { status: 400 });
  }

  try {
    const bundle = buildEvidenceBundle({
      fullName: scan.fullName,
      description: scan.description,
      stars: scan.stars,
      forks: scan.forks,
      primaryLanguage: scan.primaryLanguage,
      languages: scan.languages,
      topics: scan.topics,
      licenseName: scan.licenseName,
      defaultBranch: scan.defaultBranch,
      tree: scan.tree,
      evidenceFiles: scan.evidenceFiles,
      analysis: scan.analysis,
    });
    const { analysis, model } = await runAgentEnrichment({ analysis: scan.analysis, evidenceBundle: bundle });
    await db
      .update(scans)
      .set({
        analysis,
        analysisEngine: "openrouter",
        agentModel: model,
        agentAnalyzedAt: new Date(),
        agentError: null,
        updatedAt: new Date(),
      })
      .where(eq(scans.id, id));
    return NextResponse.json({ ok: true, analysis, model });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Agent enrichment failed.";
    await db
      .update(scans)
      .set({ agentError: message, updatedAt: new Date() })
      .where(eq(scans.id, id))
      .catch(() => undefined);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
