import { NextResponse } from "next/server";
import { getWorkstation } from "@/lib/workstation/server-data";
import { buildWorkstationBrief } from "@/lib/workstation/merge";
import { buildHtmlOutput, buildMarkdownOutput } from "@/lib/workstation/output";
import type { WorkstationSynthesis } from "@/lib/workstation/synthesis";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const url = new URL(req.url);
  const format = url.searchParams.get("format") ?? "markdown";
  const ws = await getWorkstation(id);
  if (!ws) return NextResponse.json({ error: "Workstation not found." }, { status: 404 });
  const scans = ws.repos.map((r) => r.scan);
  const roles: Record<string, string> = Object.fromEntries(ws.repos.map((r) => [r.scan.fullName ?? r.scan.url, r.role]));
  const synthesis = (ws.workstation.synthesis ?? null) as WorkstationSynthesis | null;
  const brief = buildWorkstationBrief({ workstationName: ws.workstation.name, description: ws.workstation.description, scans, roles });

  if (format === "html") {
    const html = buildHtmlOutput(ws.workstation, brief, ws.entries, synthesis);
    const filename = `${ws.workstation.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "workstation"}-merged-project-brief.html`;
    return new Response(html, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  }
  const md = buildMarkdownOutput(ws.workstation, brief, ws.entries, synthesis);
  const filename = `${ws.workstation.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "workstation"}-merged-project-brief.md`;
  return new Response(md, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
